import { DISTRICT_COORDS, haversineKm } from "../db.ts";
import { callGemini } from "./geminiClient.ts";
import { getCandidateEquipment, getUnavailableEquipmentIds } from "./matching.ts";
import { buildActivityPlanPrompt } from "./prompts.ts";

export interface ActivityPlanRequest {
  cropType: string;
  activity: string;
  farmSizeAcres: number;
  district: string;
  plannedDate?: string;
  budget?: number;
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

  const unavailableIds = getUnavailableEquipmentIds(input.plannedDate);

  const steps = template.map((tpl) => {
    const kw = tpl.search_keyword.toLowerCase();
    const candidates = rows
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
        available_on_date: r.is_available === 1 && !unavailableIds.has(r.id),
        distance_km: haversineKm(targetCoord.lat, targetCoord.lng, r.latitude, r.longitude),
      }))
      .sort((a, b) => {
        if (a.available_on_date !== b.available_on_date) return a.available_on_date ? -1 : 1;
        return a.distance_km - b.distance_km;
      });

    const matches = candidates.slice(0, 2);
    const alternatives = candidates.slice(2, 4);
    const estHours = Math.max(1, Math.ceil(acres * tpl.est_hours_per_acre));
    const sampleHourly = matches[0]?.price_per_hour || 450;
    return {
      stage: tpl.stage,
      equipment_type: tpl.equipment_type,
      requirement: tpl.requirement,
      purpose: tpl.purpose,
      estimated_hours: estHours,
      estimated_cost: estHours * sampleHourly,
      matching_listings: matches,
      alternatives,
    };
  });

  const requiredBudget = steps
    .filter((s) => s.requirement === "Required")
    .reduce((sum, s) => sum + s.estimated_cost, 0);
  const totalBudgetWithOptional = steps.reduce((sum, s) => sum + s.estimated_cost, 0);

  const budgetProvided = typeof input.budget === "number" && input.budget > 0 ? input.budget : null;
  const budgetAnalysis = budgetProvided
    ? {
        budget_provided_inr: budgetProvided,
        fits_required_budget: budgetProvided >= requiredBudget,
        fits_full_budget: budgetProvided >= totalBudgetWithOptional,
        difference_required_inr: budgetProvided - requiredBudget,
        status_label:
          budgetProvided >= totalBudgetWithOptional
            ? "Fits full sequence including optional implements"
            : budgetProvided >= requiredBudget
              ? "Covers required stages (optional implements exceed budget)"
              : "Below estimated required cost — consider Community Group Booking cost sharing",
      }
    : null;

  let advisoryNote = `Recommended ${steps.length}-stage mechanization sequence for ${input.cropType} (${input.activity}) on ${acres} acres near ${input.district}.`;
  let aiMode: "gemini" | "fallback" = "fallback";

  const aiTip = await callGemini({
    prompt: buildActivityPlanPrompt({
      activity: input.activity,
      cropType: input.cropType,
      acres,
      district: input.district,
      equipmentSequence: steps.map((s) => s.equipment_type),
    }),
  });

  if (aiTip && aiTip.length >= 10) {
    advisoryNote = aiTip.slice(0, 500);
    aiMode = "gemini";
  }

  return {
    ai_mode: aiMode,
    crop_type: input.cropType,
    activity: input.activity,
    farm_size_acres: acres,
    district: input.district,
    planned_date: input.plannedDate ?? null,
    advisory_note: advisoryNote,
    agronomy_disclaimer:
      "Advisory planning guidance only — field timing and machinery suitability depend on local soil moisture and crop variety; verify with your local Block Agriculture Officer or TNAU extension office.",
    estimated_required_budget: requiredBudget,
    estimated_full_budget: totalBudgetWithOptional,
    budget_analysis: budgetAnalysis,
    sequence: steps,
  };
}
