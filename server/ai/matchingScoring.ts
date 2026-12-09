import { formatInr, parseJsonStringArray } from "../../shared/formatters.ts";
import { haversineKm } from "../db.ts";

export interface DbEquipmentRow {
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

export const parseJsonArray = parseJsonStringArray;

const SMALL_PLOT_MACHINES = ["tiller", "mini", "reaper"];
const LARGE_PLOT_MACHINES = ["tractor", "combine", "drone", "8-row"];

function matchesEquipmentHint(row: DbEquipmentRow, reqLower: string): boolean {
  if (!reqLower) return false;
  return (
    row.name.toLowerCase().includes(reqLower) ||
    row.category_name.toLowerCase().includes(reqLower) ||
    row.description.toLowerCase().includes(reqLower)
  );
}

function scoreActivityMatch(
  row: DbEquipmentRow,
  acts: string[],
  actLower: string,
  reqMatch: boolean
): number {
  const actMatch = acts.some(
    (a) =>
      a.toLowerCase().includes(actLower) ||
      actLower.includes(a.toLowerCase()) ||
      (actLower && row.description.toLowerCase().includes(actLower))
  );
  if (actMatch && reqMatch) return 25;
  if (actMatch) return 24;
  if (reqMatch) return 22;
  const wordMatch = actLower
    .split(" ")
    .some((w) => w.length > 3 && row.description.toLowerCase().includes(w));
  return wordMatch ? 15 : 6;
}

function scoreSpecsFit(row: DbEquipmentRow, acres: number, reqMatch: boolean): number {
  if (reqMatch) return 15;
  const nameLower = row.name.toLowerCase();
  if (
    acres <= 2.5 &&
    (SMALL_PLOT_MACHINES.some((k) => nameLower.includes(k)) || row.price_per_hour <= 550)
  ) {
    return 15;
  }
  if (acres > 2.5 && LARGE_PLOT_MACHINES.some((k) => nameLower.includes(k))) {
    return 15;
  }
  return 10;
}

function scoreDistanceAndBudget(
  distanceKm: number,
  estimatedCost: number,
  budget?: number
): { distScore: number; budgetScore: number } {
  let distScore = 3;
  if (distanceKm <= 15) distScore = 15;
  else if (distanceKm <= 40) distScore = 12;
  else if (distanceKm <= 90) distScore = 9;
  else if (distanceKm <= 160) distScore = 6;

  let budgetScore = 8;
  if (budget && budget > 0) {
    if (estimatedCost <= budget) budgetScore = 10;
    else if (estimatedCost <= budget * 1.2) budgetScore = 6;
    else budgetScore = 2;
  }
  return { distScore, budgetScore };
}

function scoreConditionAndRating(condition: string, ratingAvg: number): number {
  const condBonus = condition === "Excellent" ? 3 : condition === "Good" ? 2 : 1;
  return condBonus + (ratingAvg >= 4.7 ? 2 : 1);
}

/** Computes a deterministic 7-criterion agronomy and logistics match score for one listing. */
export function buildScoredMatch(
  row: DbEquipmentRow,
  crops: string[],
  acts: string[],
  ctx: {
    input: MatchRequest;
    targetCoord: { lat: number; lng: number };
    unavailableIds: Set<number>;
    acres: number;
    estHours: number;
  }
) {
  const { input, targetCoord, unavailableIds, acres, estHours } = ctx;
  const distanceKm = haversineKm(targetCoord.lat, targetCoord.lng, row.latitude, row.longitude);
  const availableOnDate = row.is_available === 1 && !unavailableIds.has(row.id);
  const cropLower = (input.cropType || "").toLowerCase();
  const actLower = (input.activity || "").toLowerCase();
  const reqMatch = matchesEquipmentHint(row, (input.requiredEquipment || "").toLowerCase());

  const actScore = scoreActivityMatch(row, acts, actLower, reqMatch);
  const specScore = scoreSpecsFit(row, acres, reqMatch);
  const cropMatch =
    Boolean(cropLower) &&
    crops.some((c) => c.toLowerCase().includes(cropLower) || cropLower.includes(c.toLowerCase()));
  const cropScore = cropMatch ? 20 : crops.length >= 3 ? 10 : 5;

  const estimatedCost =
    estHours >= 7 ? row.price_per_day : Math.round(row.price_per_hour * estHours);
  const { distScore, budgetScore } = scoreDistanceAndBudget(
    distanceKm,
    estimatedCost,
    input.budget
  );
  const availScore = availableOnDate ? 10 : 0;
  const condScore = scoreConditionAndRating(row.condition, row.rating_avg);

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
    reason: `${row.name} scores ${totalScore}/100 for ${input.activity || "your task"} on ${input.cropType || "your crop"} (${acres} acres): ${distanceKm} km from ${input.district}, ${row.condition.toLowerCase()} condition, estimated ${formatInr(estimatedCost)}.`,
    is_demo: Boolean(row.is_demo),
  };
}
