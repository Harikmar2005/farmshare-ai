import { compareEquipmentCosts } from "../../shared/costEstimator.ts";
import { db, DISTRICT_COORDS } from "../db.ts";
import { callGemini } from "./geminiClient.ts";
import {
  buildScoredMatch,
  type DbEquipmentRow,
  type MatchRequest,
  parseJsonArray,
} from "./matchingScoring.ts";
import {
  buildMatchPrompt,
  GEMINI_MATCH_RESPONSE_SCHEMA,
  geminiMatchOutputSchema,
} from "./prompts.ts";

export type { DbEquipmentRow, MatchRequest, ScoreBreakdown } from "./matchingScoring.ts";

/** Returns equipment IDs busy via bookings, owner blocks, or confirmed/ready group bookings on dateStr. */
export function getUnavailableEquipmentIds(dateStr?: string): Set<number> {
  const unavailable = new Set<number>();
  if (!dateStr) return unavailable;

  const bookedRows = db
    .prepare(
      `SELECT equipment_id FROM bookings WHERE booking_date = ? AND status IN ('Pending', 'Accepted')
       UNION ALL
       SELECT equipment_id FROM equipment_availability WHERE blocked_date = ?
       UNION ALL
       SELECT equipment_id FROM group_bookings WHERE booking_date = ? AND status IN ('Ready', 'Confirmed')`
    )
    .all(dateStr, dateStr, dateStr) as Array<{ equipment_id: number }>;
  for (const row of bookedRows) unavailable.add(row.equipment_id);

  return unavailable;
}

/** Fetches up to 50 geo-bounded active equipment candidates near the farmer's district. */
export function getCandidateEquipment(input: MatchRequest): DbEquipmentRow[] {
  const targetCoord = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const delta = 2.5;
  const baseSelect = `SELECT e.*, c.name AS category_name, c.slug AS category_slug,
              u.full_name AS owner_name,
              COALESCE(op.business_name, u.full_name) AS business_name,
              COALESCE(op.rating_avg, 4.7) AS rating_avg,
              COALESCE(op.verification_status, 'pending') AS verification_status
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       JOIN users u ON u.id = e.owner_id
       LEFT JOIN owner_profiles op ON op.user_id = e.owner_id`;

  const cropHint = input.cropType.trim() ? `%${input.cropType.trim().toLowerCase()}%` : null;
  const reqHint = input.requiredEquipment?.trim()
    ? `%${input.requiredEquipment.trim().toLowerCase()}%`
    : null;

  const bounded = db
    .prepare(
      `${baseSelect}
       WHERE e.status = 'active' AND u.is_active = 1
         AND e.latitude BETWEEN ? AND ? AND e.longitude BETWEEN ? AND ?
       ORDER BY
         CASE WHEN ? IS NOT NULL AND (LOWER(e.name) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(e.description) LIKE ?) THEN 0 ELSE 1 END,
         CASE WHEN ? IS NOT NULL AND LOWER(e.suitable_crops_json) LIKE ? THEN 0 ELSE 1 END,
         (ABS(e.latitude - ?) + ABS(e.longitude - ?)) ASC
       LIMIT 50`
    )
    .all(
      targetCoord.lat - delta,
      targetCoord.lat + delta,
      targetCoord.lng - delta,
      targetCoord.lng + delta,
      reqHint,
      reqHint,
      reqHint,
      reqHint,
      cropHint,
      cropHint,
      targetCoord.lat,
      targetCoord.lng
    ) as DbEquipmentRow[];

  if (bounded.length >= 5) return bounded;

  return db
    .prepare(
      `${baseSelect}
       WHERE e.status = 'active' AND u.is_active = 1
       ORDER BY (ABS(e.latitude - ?) + ABS(e.longitude - ?)) ASC
       LIMIT 50`
    )
    .all(targetCoord.lat, targetCoord.lng) as DbEquipmentRow[];
}

function applyAiExplanations(
  topCandidates: Array<{ equipment_id: number; reason: string }>,
  candidateIds: Set<number>,
  explanations?: Array<{ equipment_id: number; reason: string }>
): void {
  if (!explanations) return;
  const mapById = new Map<number, string>();
  for (const item of explanations) {
    if (candidateIds.has(item.equipment_id)) mapById.set(item.equipment_id, item.reason);
  }
  for (const candidate of topCandidates) {
    const aiReason = mapById.get(candidate.equipment_id);
    if (aiReason) candidate.reason = aiReason;
  }
}

function computeMatchConfidence(
  input: MatchRequest,
  topScore: number,
  anyAvailable: boolean
): {
  confidence_level: "high" | "medium" | "low";
  confidence_reason: string;
  missing_info_warnings: string[];
} {
  const missing: string[] = [];
  if (!input.requiredDate) {
    missing.push("Target booking date not provided — date availability cannot be guaranteed.");
  }
  if (!input.budget || input.budget <= 0) {
    missing.push("Max budget not provided — budget ranking used default mid-range assumptions.");
  }
  if (!input.requiredEquipment?.trim()) {
    missing.push("No preferred machine keyword given — matched broadly by crop and stage.");
  }

  if (!anyAvailable || topScore < 55) {
    return {
      confidence_level: "low",
      confidence_reason: !anyAvailable
        ? "Top matches appear occupied on the selected date; review nearby available alternatives."
        : "Limited exact agronomy match found near your district — review specifications before booking.",
      missing_info_warnings: missing,
    };
  }
  if (missing.length >= 2 || topScore < 75) {
    return {
      confidence_level: "medium",
      confidence_reason:
        "Good match score from local listings; adding target date and budget improves precision.",
      missing_info_warnings: missing,
    };
  }
  return {
    confidence_level: "high",
    confidence_reason:
      "Strong alignment across crop, farming activity, verified availability, proximity, and budget.",
    missing_info_warnings: missing,
  };
}

/**
 * Scores local equipment against 7 agronomy criteria with confidence indicators, alternatives, and cost comparison.
 */
export async function recommendEquipment(input: MatchRequest) {
  const unavailableIds = getUnavailableEquipmentIds(input.requiredDate);
  const targetCoord = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const acres = Math.max(0.5, Number(input.farmSizeAcres) || 2);
  const estHours = Math.max(2, Math.min(16, Math.ceil(acres * 1.5)));

  const scored = getCandidateEquipment(input).map((row) =>
    buildScoredMatch(
      row,
      parseJsonArray(row.suitable_crops_json),
      parseJsonArray(row.suitable_activities_json),
      { input, targetCoord, unavailableIds, acres, estHours }
    )
  );

  scored.sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    return b.match_score - a.match_score || a.distance_km - b.distance_km;
  });

  const topCandidates = scored.slice(0, 5);
  const topIds = new Set(topCandidates.map((c) => c.equipment_id));
  const alternatives = scored
    .filter((item) => item.available && !topIds.has(item.equipment_id))
    .slice(0, 3);

  const confidence = computeMatchConfidence(
    input,
    topCandidates[0]?.match_score ?? 0,
    topCandidates.some((c) => c.available)
  );

  const costComparison = compareEquipmentCosts(
    topCandidates.map((c) => ({
      id: c.equipment_id,
      name: c.name,
      district: c.district,
      price_per_hour: c.price_per_hour,
      price_per_day: c.price_per_day,
      distance_km: c.distance_km,
    })),
    {
      duration_type: estHours >= 7 ? "days" : "hours",
      duration_value: estHours >= 7 ? 1 : estHours,
      fulfillment: "Pickup",
    }
  ).map((c) => ({
    equipment_id: c.id,
    name: c.name,
    base_rental_inr: c.breakdown.base_rental_inr,
    total_estimated_inr: c.breakdown.total_estimated_inr,
  }));

  if (topCandidates.length > 0) {
    const prompt = buildMatchPrompt({
      cropType: input.cropType,
      activity: input.activity,
      requiredEquipment: input.requiredEquipment,
      acres,
      district: input.district,
      requiredDate: input.requiredDate,
      budget: input.budget,
      candidates: topCandidates.map((c) => ({
        equipment_id: c.equipment_id,
        name: c.name,
        category: c.category_name,
        distance_km: c.distance_km,
        estimated_cost_inr: c.estimated_cost,
        available: c.available,
        match_score: c.match_score,
      })),
    });
    const aiData = await callGemini({
      prompt,
      schema: geminiMatchOutputSchema,
      responseSchema: GEMINI_MATCH_RESPONSE_SCHEMA,
    });

    if (aiData) {
      applyAiExplanations(topCandidates, topIds, aiData.explanations);
      return {
        ai_mode: "gemini" as const,
        summary:
          aiData.summary ||
          `Top ${topCandidates.length} verified matches near ${input.district} for ${input.cropType} (${input.activity}).`,
        ...confidence,
        cost_comparison: costComparison,
        alternatives,
        recommendations: topCandidates,
      };
    }
  }

  return {
    ai_mode: "fallback" as const,
    summary: `Top ${topCandidates.length} database-verified equipment matches near ${input.district} ranked by crop, activity, distance, and budget fit.`,
    ...confidence,
    cost_comparison: costComparison,
    alternatives,
    recommendations: topCandidates,
  };
}
