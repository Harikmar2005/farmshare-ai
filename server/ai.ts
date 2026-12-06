import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { db, DISTRICT_COORDS, haversineKm } from "./db.ts";

const GEMINI_TIMEOUT_MS = 8000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("AI request timed out")), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const geminiMatchOutputSchema = z.object({
  summary: z.string().trim().min(5).max(500).optional(),
  explanations: z
    .array(
      z.object({
        equipment_id: z.number().int().positive(),
        reason: z.string().trim().min(5).max(400),
      })
    )
    .optional(),
});

interface DbEquipmentRow {
  id: number;
  owner_id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  name: string;
  tamil_name: string;
  description: string;
  image_url: string;
  image_kind: string;
  price_per_hour: number;
  price_per_day: number;
  village: string;
  town: string;
  district: string;
  latitude: number;
  longitude: number;
  condition: string;
  specifications_json: string;
  suitable_crops_json: string;
  suitable_activities_json: string;
  is_available: number;
  status: string;
  is_demo: number;
  owner_name: string;
  business_name: string;
  rating_avg: number;
  verification_status: string;
}

function parseJsonArray(raw: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

function getUnavailableEquipmentIds(dateStr?: string): Set<number> {
  const unavailable = new Set<number>();
  if (!dateStr) return unavailable;

  const bookedRows = db
    .prepare(
      `SELECT equipment_id FROM bookings
       WHERE booking_date = ? AND status IN ('Pending', 'Accepted')`
    )
    .all(dateStr) as Array<{ equipment_id: number }>;
  for (const row of bookedRows) {
    unavailable.add(row.equipment_id);
  }

  const blockedRows = db
    .prepare(
      `SELECT equipment_id FROM equipment_availability
       WHERE blocked_date = ?`
    )
    .all(dateStr) as Array<{ equipment_id: number }>;
  for (const row of blockedRows) {
    unavailable.add(row.equipment_id);
  }

  return unavailable;
}

function getCandidateEquipment(input: MatchRequest): DbEquipmentRow[] {
  const targetCoord = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const latDelta = 2.5;
  const lngDelta = 2.5;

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
       WHERE e.status = 'active'
         AND u.is_active = 1
         AND e.latitude BETWEEN ? AND ?
         AND e.longitude BETWEEN ? AND ?
       ORDER BY
         CASE WHEN ? IS NOT NULL AND (LOWER(e.name) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(e.description) LIKE ?) THEN 0 ELSE 1 END,
         CASE WHEN ? IS NOT NULL AND LOWER(e.suitable_crops_json) LIKE ? THEN 0 ELSE 1 END,
         (ABS(e.latitude - ?) + ABS(e.longitude - ?)) ASC
       LIMIT 50`
    )
    .all(
      targetCoord.lat - latDelta,
      targetCoord.lat + latDelta,
      targetCoord.lng - lngDelta,
      targetCoord.lng + lngDelta,
      reqHint,
      reqHint,
      reqHint,
      reqHint,
      cropHint,
      cropHint,
      targetCoord.lat,
      targetCoord.lng
    ) as DbEquipmentRow[];

  if (bounded.length >= 5) {
    return bounded;
  }

  return db
    .prepare(
      `${baseSelect}
       WHERE e.status = 'active' AND u.is_active = 1
       ORDER BY (ABS(e.latitude - ?) + ABS(e.longitude - ?)) ASC
       LIMIT 50`
    )
    .all(targetCoord.lat, targetCoord.lng) as DbEquipmentRow[];
}

export interface MatchRequest {
  cropType: string;
  activity: string;
  requiredEquipment?: string;
  farmSizeAcres: number;
  district: string;
  requiredDate?: string;
  budget?: number;
}

export interface ScoreBreakdown {
  activity: number;
  crop: number;
  specs_fit: number;
  distance: number;
  availability: number;
  budget: number;
  condition_rating: number;
}

/**
 * Scores local equipment against 7 agronomy/logistics criteria and enriches explanations with Gemini AI when configured.
 */
export async function recommendEquipment(input: MatchRequest) {
  const rows = getCandidateEquipment(input).map((row) => ({
    row,
    crops: parseJsonArray(row.suitable_crops_json),
    acts: parseJsonArray(row.suitable_activities_json),
  }));
  const unavailableIds = getUnavailableEquipmentIds(input.requiredDate);
  const targetCoord = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const cropLower = (input.cropType || "").toLowerCase();
  const actLower = (input.activity || "").toLowerCase();
  const reqLower = (input.requiredEquipment || "").toLowerCase();
  const acres = Math.max(0.5, Number(input.farmSizeAcres) || 2);
  const estHours = Math.max(2, Math.min(16, Math.ceil(acres * 1.5)));

  const scored = rows.map(({ row, crops, acts }) => {
    const distanceKm = haversineKm(targetCoord.lat, targetCoord.lng, row.latitude, row.longitude);
    const availableOnDate = row.is_available === 1 && !unavailableIds.has(row.id);

    // 1. Farming activity compatibility (25)
    let actScore = 6;
    const actMatch = acts.some(
      (a) =>
        a.toLowerCase().includes(actLower) ||
        actLower.includes(a.toLowerCase()) ||
        (actLower && row.description.toLowerCase().includes(actLower))
    );
    const reqMatch =
      reqLower &&
      (row.name.toLowerCase().includes(reqLower) ||
        row.category_name.toLowerCase().includes(reqLower) ||
        row.description.toLowerCase().includes(reqLower));

    if (actMatch && reqMatch) actScore = 25;
    else if (actMatch) actScore = 24;
    else if (reqMatch) actScore = 22;
    else if (
      actLower.split(" ").some((w) => w.length > 3 && row.description.toLowerCase().includes(w))
    ) {
      actScore = 15;
    }

    // 2. Crop suitability (20)
    let cropScore = 5;
    if (
      cropLower &&
      crops.some((c) => c.toLowerCase().includes(cropLower) || cropLower.includes(c.toLowerCase()))
    ) {
      cropScore = 20;
    } else if (crops.length >= 3) {
      cropScore = 10;
    }

    // 3. Equipment specs & farm size fit (15)
    let specScore = 10;
    if (reqMatch) {
      specScore = 15;
    } else if (
      acres <= 2.5 &&
      (row.name.toLowerCase().includes("tiller") ||
        row.name.toLowerCase().includes("mini") ||
        row.name.toLowerCase().includes("reaper") ||
        row.price_per_hour <= 550)
    ) {
      specScore = 15;
    } else if (
      acres > 2.5 &&
      (row.name.toLowerCase().includes("tractor") ||
        row.name.toLowerCase().includes("combine") ||
        row.name.toLowerCase().includes("drone") ||
        row.name.toLowerCase().includes("8-row"))
    ) {
      specScore = 15;
    }

    // 4. Distance from farmer (15)
    let distScore = 3;
    if (distanceKm <= 15) distScore = 15;
    else if (distanceKm <= 40) distScore = 12;
    else if (distanceKm <= 90) distScore = 9;
    else if (distanceKm <= 160) distScore = 6;

    // 5. Availability (10)
    const availScore = availableOnDate ? 10 : 0;

    // 6. Rental price vs budget (10)
    const estimatedCost =
      estHours >= 7 ? row.price_per_day : Math.round(row.price_per_hour * estHours);
    let budgetScore = 8;
    if (input.budget && input.budget > 0) {
      if (estimatedCost <= input.budget) budgetScore = 10;
      else if (estimatedCost <= input.budget * 1.2) budgetScore = 6;
      else budgetScore = 2;
    }

    // 7. Condition & owner rating (5)
    const condBonus = row.condition === "Excellent" ? 3 : row.condition === "Good" ? 2 : 1;
    const ratingBonus = row.rating_avg >= 4.7 ? 2 : 1;
    const condScore = condBonus + ratingBonus;

    const score_breakdown: ScoreBreakdown = {
      activity: actScore,
      crop: cropScore,
      specs_fit: specScore,
      distance: distScore,
      availability: availScore,
      budget: budgetScore,
      condition_rating: condScore,
    };

    const totalScore = Math.min(
      99,
      Math.max(
        15,
        actScore + cropScore + specScore + distScore + availScore + budgetScore + condScore
      )
    );

    const deterministicReason = `${row.name} scores ${totalScore}/100 for ${input.activity || "your task"} on ${input.cropType || "your crop"} (${acres} acres): ${distanceKm} km from ${input.district}, ${row.condition.toLowerCase()} condition, estimated ₹${estimatedCost.toLocaleString("en-IN")}.`;

    return {
      equipment_id: row.id,
      name: row.name,
      tamil_name: row.tamil_name,
      category_name: row.category_name,
      image_url: row.image_url,
      image_kind: row.image_kind,
      district: row.district,
      town: row.town,
      owner_business: row.business_name,
      rating_avg: row.rating_avg,
      condition: row.condition,
      price_per_hour: row.price_per_hour,
      price_per_day: row.price_per_day,
      estimated_cost: estimatedCost,
      estimated_duration_label: estHours >= 7 ? "1 full day" : `${estHours} hours`,
      distance_km: distanceKm,
      available: availableOnDate,
      match_score: totalScore,
      score_breakdown,
      reason: deterministicReason,
      is_demo: Boolean(row.is_demo),
    };
  });

  scored.sort((a, b) => {
    if (a.available !== b.available) return a.available ? -1 : 1;
    return b.match_score - a.match_score || a.distance_km - b.distance_km;
  });

  const topCandidates = scored.slice(0, 5);
  const candidateIds = new Set(topCandidates.map((c) => c.equipment_id));
  const ai = getGeminiClient();

  if (ai && topCandidates.length > 0) {
    try {
      const prompt = `You are an agronomy equipment advisor for Tamil Nadu farmers on FarmShare AI.
Farmer request:
- Crop: ${input.cropType}
- Activity: ${input.activity}
- Requested Equipment Keyword: ${input.requiredEquipment || "Any suitable"}
- Farm Size: ${acres} acres
- District: ${input.district}
- Date: ${input.requiredDate || "Flexible"}
- Budget: ${input.budget ? `INR ${input.budget}` : "Flexible"}

Below are the ONLY real database-verified equipment items available. Do NOT invent any equipment, prices, availability, or distances. Return concise, practical 1-2 sentence explanations for each equipment_id explaining why it suits this farmer's crop, acreage, and cost.
Candidates:
${JSON.stringify(
  topCandidates.map((c) => ({
    equipment_id: c.equipment_id,
    name: c.name,
    category: c.category_name,
    distance_km: c.distance_km,
    estimated_cost_inr: c.estimated_cost,
    available: c.available,
    match_score: c.match_score,
  }))
)}`;

      const response = await withTimeout(
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                explanations: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      equipment_id: { type: Type.INTEGER },
                      reason: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        }),
        GEMINI_TIMEOUT_MS
      );

      const rawJson: unknown = JSON.parse((response.text || "{}").trim());
      const validated = geminiMatchOutputSchema.safeParse(rawJson);

      if (validated.success) {
        if (validated.data.explanations) {
          const mapById = new Map<number, string>();
          for (const item of validated.data.explanations) {
            if (candidateIds.has(item.equipment_id)) {
              mapById.set(item.equipment_id, item.reason);
            }
          }
          for (const candidate of topCandidates) {
            const aiReason = mapById.get(candidate.equipment_id);
            if (aiReason) candidate.reason = aiReason;
          }
        }

        return {
          ai_mode: "gemini" as const,
          summary:
            validated.data.summary ||
            `Top ${topCandidates.length} verified matches near ${input.district} for ${input.cropType} (${input.activity}).`,
          recommendations: topCandidates,
        };
      }
    } catch {
      // Fallback cleanly to deterministic explanation on timeout or API error
    }
  }

  return {
    ai_mode: "fallback" as const,
    summary: `Top ${topCandidates.length} database-verified equipment matches near ${input.district} ranked by crop, activity, distance, and budget fit.`,
    recommendations: topCandidates,
  };
}

export interface ActivityPlanRequest {
  cropType: string;
  activity: string;
  farmSizeAcres: number;
  district: string;
}

interface ActivityStepTemplate {
  stage: number;
  equipment_type: string;
  requirement: "Required" | "Optional";
  purpose: string;
  search_keyword: string;
  est_hours_per_acre: number;
}

const ACTIVITY_TEMPLATES: Record<string, ActivityStepTemplate[]> = {
  "Paddy field preparation": [
    {
      stage: 1,
      equipment_type: "Tractor (45–50 HP)",
      requirement: "Required",
      purpose: "Primary ploughing and wet puddling power to break compacted soil layers.",
      search_keyword: "Tractor",
      est_hours_per_acre: 1.5,
    },
    {
      stage: 2,
      equipment_type: "Rotavator / Power Tiller",
      requirement: "Required",
      purpose: "Pulverizes clods and incorporates green manure evenly into muddy puddle.",
      search_keyword: "Rotavator",
      est_hours_per_acre: 1.5,
    },
    {
      stage: 3,
      equipment_type: "Laser Land Leveller",
      requirement: "Optional",
      purpose: "Levels field within ±2 mm so standing water stays uniform and saves 25% water.",
      search_keyword: "Leveller",
      est_hours_per_acre: 1.2,
    },
  ],
  "Paddy transplantation": [
    {
      stage: 1,
      equipment_type: "Power Tiller (Final Puddling)",
      requirement: "Optional",
      purpose: "Light final smoothing 24 hours before mat nursery transplanting.",
      search_keyword: "Power Tiller",
      est_hours_per_acre: 1.2,
    },
    {
      stage: 2,
      equipment_type: "8-Row Paddy Rice Transplanter",
      requirement: "Required",
      purpose: "Plants seedlings at uniform 30x14 cm spacing, reducing labour shortages.",
      search_keyword: "Transplanter",
      est_hours_per_acre: 1.0,
    },
    {
      stage: 3,
      equipment_type: "Rotary Fertilizer Spreader",
      requirement: "Optional",
      purpose: "Even basal DAP/potash broadcasting before or after seedling establishment.",
      search_keyword: "Spreader",
      est_hours_per_acre: 0.5,
    },
  ],
  "Sugarcane cultivation": [
    {
      stage: 1,
      equipment_type: "3-Furrow Reversible Disc Plough",
      requirement: "Required",
      purpose: "Deep primary tillage (25–30 cm) essential for deep sugarcane root penetration.",
      search_keyword: "Disc Plough",
      est_hours_per_acre: 2.0,
    },
    {
      stage: 2,
      equipment_type: "Power Inter-Row Weeder",
      requirement: "Required",
      purpose: "Keeps wide 4–5 ft paired rows weed-free and aerates root zone.",
      search_keyword: "Weeder",
      est_hours_per_acre: 1.5,
    },
    {
      stage: 3,
      equipment_type: "Rain-Gun Sprinkler / Sugarcane Harvester",
      requirement: "Optional",
      purpose: "High-coverage moisture support during grand growth & mechanized billet harvest.",
      search_keyword: "Sugarcane",
      est_hours_per_acre: 1.5,
    },
  ],
  "Groundnut sowing": [
    {
      stage: 1,
      equipment_type: "9-Tyne Cultivator",
      requirement: "Required",
      purpose: "Creates fine, friable red-loam tilth for smooth pod peg penetration.",
      search_keyword: "Cultivator",
      est_hours_per_acre: 1.2,
    },
    {
      stage: 2,
      equipment_type: "9-Row Groundnut Seed Drill / Planter",
      requirement: "Required",
      purpose: "Meters kernels at uniform 5 cm depth without splitting seed coats.",
      search_keyword: "Groundnut",
      est_hours_per_acre: 1.0,
    },
    {
      stage: 3,
      equipment_type: "Groundnut Decorticator Sheller",
      requirement: "Optional",
      purpose: "Fast pre-sowing pod shelling or post-harvest kernel separation.",
      search_keyword: "Decorticator",
      est_hours_per_acre: 0.8,
    },
  ],
  Harvesting: [
    {
      stage: 1,
      equipment_type: "Combine Harvester / Paddy Reaper",
      requirement: "Required",
      purpose: "Cuts, threshes, and cleans mature crop rapidly before unseasonal rains.",
      search_keyword: "Harvester",
      est_hours_per_acre: 1.2,
    },
    {
      stage: 2,
      equipment_type: "Hydraulic Tipping Trailer / Mini Truck",
      requirement: "Required",
      purpose: "Moves harvested grain sacks quickly from field bund to procurement center.",
      search_keyword: "Trailer",
      est_hours_per_acre: 1.0,
    },
    {
      stage: 3,
      equipment_type: "Mobile Batch Grain Dryer",
      requirement: "Optional",
      purpose: "Reduces grain moisture to 12% safely for higher mandi grade price.",
      search_keyword: "Dryer",
      est_hours_per_acre: 1.0,
    },
  ],
  Irrigation: [
    {
      stage: 1,
      equipment_type: "5HP Solar / 8HP Diesel Water Pump",
      requirement: "Required",
      purpose: "Reliable high-discharge lift from open well, borewell, or canal.",
      search_keyword: "Pump",
      est_hours_per_acre: 2.0,
    },
    {
      stage: 2,
      equipment_type: "Rain-Gun Sprinkler Rig / Water Tanker",
      requirement: "Optional",
      purpose: "Distributes water uniformly across dryland plots or young orchards.",
      search_keyword: "Sprinkler",
      est_hours_per_acre: 2.0,
    },
  ],
  "Weed removal": [
    {
      stage: 1,
      equipment_type: "3HP Power Inter-Row Weeder",
      requirement: "Required",
      purpose: "Mechanical uprooting between crop rows without chemical residue.",
      search_keyword: "Weeder",
      est_hours_per_acre: 1.5,
    },
    {
      stage: 2,
      equipment_type: "Brush Cutter / Boom Sprayer",
      requirement: "Optional",
      purpose: "Clears field bunds or applies targeted selective pre-emergence spray.",
      search_keyword: "Brush Cutter",
      est_hours_per_acre: 1.0,
    },
  ],
};

/**
 * Generates a staged mechanization plan with required/optional equipment, hours, budget estimate, and nearby matches.
 */
export async function getActivityPlan(input: ActivityPlanRequest) {
  const acres = Math.max(0.5, Number(input.farmSizeAcres) || 2);
  const targetCoord = DISTRICT_COORDS[input.district] || DISTRICT_COORDS.Thanjavur;
  const rows = getCandidateEquipment({
    cropType: input.cropType,
    activity: input.activity,
    farmSizeAcres: acres,
    district: input.district,
  });

  const template =
    ACTIVITY_TEMPLATES[input.activity] || ACTIVITY_TEMPLATES["Paddy field preparation"];

  const steps = template.map((tpl) => {
    const kw = tpl.search_keyword.toLowerCase();
    const matches = rows
      .filter(
        (r) =>
          r.name.toLowerCase().includes(kw) ||
          r.description.toLowerCase().includes(kw) ||
          r.category_name.toLowerCase().includes(kw)
      )
      .map((r) => ({
        id: r.id,
        name: r.name,
        tamil_name: r.tamil_name,
        district: r.district,
        price_per_hour: r.price_per_hour,
        price_per_day: r.price_per_day,
        image_url: r.image_url,
        distance_km: haversineKm(targetCoord.lat, targetCoord.lng, r.latitude, r.longitude),
      }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 2);

    const estHours = Math.max(1, Math.ceil(acres * tpl.est_hours_per_acre));
    const sampleHourly = matches[0]?.price_per_hour || 450;
    const estCost = estHours * sampleHourly;

    return {
      stage: tpl.stage,
      equipment_type: tpl.equipment_type,
      requirement: tpl.requirement,
      purpose: tpl.purpose,
      estimated_hours: estHours,
      estimated_cost: estCost,
      matching_listings: matches,
    };
  });

  const requiredBudget = steps
    .filter((s) => s.requirement === "Required")
    .reduce((sum, s) => sum + s.estimated_cost, 0);
  const totalBudgetWithOptional = steps.reduce((sum, s) => sum + s.estimated_cost, 0);

  let advisoryNote = `Recommended ${steps.length}-stage mechanization sequence for ${input.cropType} (${input.activity}) on ${acres} acres near ${input.district}.`;
  let aiMode: "gemini" | "fallback" = "fallback";

  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `Give a practical 2-sentence Tamil Nadu agronomy tip for a farmer performing "${input.activity}" for "${input.cropType}" on ${acres} acres in ${input.district}, referencing this equipment sequence: ${steps.map((s) => s.equipment_type).join(" -> ")}.`,
        }),
        GEMINI_TIMEOUT_MS
      );
      const text = response.text?.trim();
      if (text && text.length >= 10) {
        advisoryNote = text.slice(0, 500);
        aiMode = "gemini";
      }
    } catch {
      // keep deterministic note
    }
  }

  return {
    ai_mode: aiMode,
    crop_type: input.cropType,
    activity: input.activity,
    farm_size_acres: acres,
    district: input.district,
    advisory_note: advisoryNote,
    estimated_required_budget: requiredBudget,
    estimated_full_budget: totalBudgetWithOptional,
    sequence: steps,
  };
}

/**
 * Processes bilingual Tamil and English voice/text queries into verified local equipment recommendations and booking steps.
 */
export async function processFarmVoiceQuery(input: {
  query: string;
  language: "ta" | "en";
  district?: string;
}) {
  const q = input.query.trim();
  const qLower = q.toLowerCase();
  const district = input.district || "Thanjavur";
  const targetCoord = DISTRICT_COORDS[district] || DISTRICT_COORDS.Thanjavur;

  const districtAliases: Record<string, string[]> = {
    Thanjavur: ["thanjavur", "தஞ்சாவூர்", "தஞ்சாவூ", "தஞ்சை"],
    Trichy: ["trichy", "tiruchirappalli", "திருச்சி"],
    Madurai: ["madurai", "மதுரை"],
    Coimbatore: ["coimbatore", "kovai", "கோவை", "கோயம்புத்தூர்", "கோயம்புத்தூ"],
    Salem: ["salem", "சேலம்", "சேலத்"],
    Erode: ["erode", "ஈரோடு", "ஈரோட்"],
    Chennai: ["chennai", "சென்னை"],
  };
  let detectedDistrict = district;
  for (const [dist, words] of Object.entries(districtAliases)) {
    if (words.some((w) => qLower.includes(w))) {
      detectedDistrict = dist;
      break;
    }
  }
  const activeCoord = DISTRICT_COORDS[detectedDistrict] || targetCoord;
  const rows = getCandidateEquipment({
    cropType: "",
    activity: "",
    farmSizeAcres: 2,
    district: detectedDistrict,
  });

  const keywordGroups: Array<{ terms: string[]; matchers: string[] }> = [
    {
      terms: ["அறுவடை", "harvest", "combine", "reaper", "நெல் அறுவடை"],
      matchers: ["harvester", "reaper", "thresher"],
    },
    {
      terms: ["டிராக்டர்", "tractor", "உழவு", "நிலம்", "ரோட்டாவேட்டர்", "rotavator", "plough"],
      matchers: ["tractor", "rotavator", "plough", "cultivator", "tiller"],
    },
    {
      terms: ["நடவு", "transplanter", "விதை", "seed", "planter"],
      matchers: ["transplanter", "seed", "planter"],
    },
    {
      terms: ["தெளிப்பான்", "drone", "sprayer", "பூச்சி", "களை", "weeder"],
      matchers: ["drone", "sprayer", "weeder", "brush cutter"],
    },
    {
      terms: ["நீர்", "பம்ப்", "pump", "irrigation", "பாசனம்", "sprinkler"],
      matchers: ["pump", "sprinkler", "tanker"],
    },
    {
      terms: ["வண்டி", "trailer", "truck", "போக்குவரத்து", "டிரெய்லர்"],
      matchers: ["trailer", "truck"],
    },
    {
      terms: ["ஒரு ஏக்கர்", "1 acre", "small", "சிறு", "கருவி"],
      matchers: ["tiller", "reaper", "weeder", "brush"],
    },
  ];

  const matchedTokens: string[] = [];
  for (const grp of keywordGroups) {
    if (grp.terms.some((t) => qLower.includes(t))) {
      matchedTokens.push(...grp.matchers);
    }
  }

  const ranked = rows
    .map((r) => {
      const dist = haversineKm(activeCoord.lat, activeCoord.lng, r.latitude, r.longitude);
      let rel = 0;
      const hay =
        `${r.name} ${r.tamil_name} ${r.description} ${r.category_name} ${r.suitable_crops_json}`.toLowerCase();
      for (const tok of matchedTokens) {
        if (hay.includes(tok)) rel += 10;
      }
      if (r.district.toLowerCase() === detectedDistrict.toLowerCase()) rel += 5;
      if (qLower.includes("நெல்") || qLower.includes("paddy")) {
        if (r.suitable_crops_json.toLowerCase().includes("paddy")) rel += 4;
      }
      return { row: r, dist, rel };
    })
    .sort((a, b) => b.rel - a.rel || a.dist - b.dist);

  const topMatches = ranked.slice(0, 4).map(({ row, dist }) => ({
    id: row.id,
    name: row.name,
    tamil_name: row.tamil_name,
    category_name: row.category_name,
    district: row.district,
    town: row.town,
    distance_km: dist,
    price_per_hour: row.price_per_hour,
    price_per_day: row.price_per_day,
    image_url: row.image_url,
    is_available: Boolean(row.is_available),
  }));

  const bookingStepsTa = [
    "கீழே உள்ள பொருத்தமான இயந்திரத்தைத் தேர்ந்தெடுக்கவும்.",
    "தேவைப்படும் தேதி மற்றும் மணிநேரம்/நாட்களைத் தேர்வு செய்யவும்.",
    "உடனடி மதிப்பிடப்பட்ட வாடகையைப் பார்த்து 'Booking Request' அனுப்பவும்.",
  ];
  const bookingStepsEn = [
    "Select a matching machine card below.",
    "Pick your date and hours or days needed.",
    "Review the calculated estimate and submit your booking request.",
  ];

  const isTamil = input.language === "ta" || /[\u0B80-\u0BFF]/.test(q);
  const topLead = topMatches[0];

  let replyText = isTamil
    ? `${detectedDistrict} பகுதிக்கு அருகில் உங்கள் தேவைக்கு ஏற்ற ${topMatches.length} இயந்திரங்கள் கிடைக்கின்றன. குறிப்பாக ${topLead ? `${topLead.tamil_name} (₹${topLead.price_per_hour}/மணி, ${topLead.distance_km} கி.மீ)` : "பொருத்தமான இயந்திரம்"} நேரடியாக முன்பதிவு செய்ய தயாராக உள்ளது.`
    : `Found ${topMatches.length} verified agricultural machines near ${detectedDistrict}. Top match: ${topLead ? `${topLead.name} at ₹${topLead.price_per_hour}/hr (${topLead.distance_km} km away)` : "ready to book"}.`;

  let aiMode: "gemini" | "fallback" = "fallback";
  const ai = getGeminiClient();

  if (ai) {
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `You are Farm Voice AI, a warm and practical agricultural machinery assistant for Tamil Nadu farmers.
User question: "${q}"
Preferred response language: ${isTamil ? "Tamil (தமிழ்)" : "English"}
Detected location: ${detectedDistrict}

Only reference these verified database listings (do not invent other machines or prices):
${JSON.stringify(
  topMatches.map((m) => ({
    name: m.name,
    tamil_name: m.tamil_name,
    district: m.district,
    distance_km: m.distance_km,
    price_per_hour_inr: m.price_per_hour,
    price_per_day_inr: m.price_per_day,
  }))
)}

Respond in ${isTamil ? "clear, natural Tamil" : "clear, simple English"} in 3-4 concise sentences: directly answer the farmer's question, recommend the best matching machine(s) with exact INR rates, and mention how to book on FarmShare AI.`,
        }),
        GEMINI_TIMEOUT_MS
      );
      const text = response.text?.trim();
      if (text && text.length >= 10) {
        replyText = text.slice(0, 800);
        aiMode = "gemini";
      }
    } catch {
      // Use deterministic Tamil/English fallback reply
    }
  }

  return {
    ai_mode: aiMode,
    language: isTamil ? "ta" : "en",
    detected_district: detectedDistrict,
    reply: replyText,
    booking_steps: isTamil ? bookingStepsTa : bookingStepsEn,
    equipment: topMatches,
  };
}
