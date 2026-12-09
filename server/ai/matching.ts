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

function getUnavailableEquipmentIds(dateStr?: string): Set<number> {
  const unavailable = new Set<number>();
  if (!dateStr) return unavailable;

  const bookedRows = db
    .prepare(
      `SELECT equipment_id FROM bookings WHERE booking_date = ? AND status IN ('Pending', 'Accepted')`
    )
    .all(dateStr) as Array<{ equipment_id: number }>;
  for (const row of bookedRows) unavailable.add(row.equipment_id);

  const blockedRows = db
    .prepare(`SELECT equipment_id FROM equipment_availability WHERE blocked_date = ?`)
    .all(dateStr) as Array<{ equipment_id: number }>;
  for (const row of blockedRows) unavailable.add(row.equipment_id);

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

/**
 * Scores local equipment against 7 agronomy/logistics criteria and enriches explanations with Gemini AI when configured.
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
  const candidateIds = new Set(topCandidates.map((c) => c.equipment_id));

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
      applyAiExplanations(topCandidates, candidateIds, aiData.explanations);
      return {
        ai_mode: "gemini" as const,
        summary:
          aiData.summary ||
          `Top ${topCandidates.length} verified matches near ${input.district} for ${input.cropType} (${input.activity}).`,
        recommendations: topCandidates,
      };
    }
  }

  return {
    ai_mode: "fallback" as const,
    summary: `Top ${topCandidates.length} database-verified equipment matches near ${input.district} ranked by crop, activity, distance, and budget fit.`,
    recommendations: topCandidates,
  };
}
