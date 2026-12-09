import type { EquipmentAlternative } from "../../types.ts";
import type { EquipmentDetailResponse } from "./types.ts";

function isEquipmentAlternative(item: unknown): item is EquipmentAlternative {
  return (
    typeof item === "object" &&
    item !== null &&
    "id" in item &&
    typeof item.id === "number" &&
    "name" in item &&
    typeof item.name === "string"
  );
}

/** Extracts nearby alternative equipment entries from a 409 conflict payload. */
export function extractAlternatives(data: unknown): EquipmentAlternative[] {
  if (typeof data !== "object" || data === null || !("alternatives" in data)) return [];
  const raw = data.alternatives;
  return Array.isArray(raw) ? raw.filter(isEquipmentAlternative) : [];
}

function buildUnavailableDatesSet(activeDetail: EquipmentDetailResponse | null): Set<string> {
  return new Set([
    ...(activeDetail?.blocked_dates.map((b) => b.blocked_date) || []),
    ...(activeDetail?.booked_dates.map((b) => b.booking_date) || []),
  ]);
}

function checkHasFreeDateInWindow(
  isAvailable: boolean,
  windowStartMs: number,
  unavailableSet: Set<string>
): boolean {
  if (!isAvailable) return false;
  for (let i = 0; i < 30; i += 1) {
    const candidate = new Date(windowStartMs + i * 86400000).toISOString().slice(0, 10);
    if (!unavailableSet.has(candidate)) return true;
  }
  return false;
}

/** Computes sorted unavailable dates and whether nearby alternatives should be displayed/loaded. */
export function deriveBookingAvailability(params: {
  activeDetail: EquipmentDetailResponse | null;
  bookingDate: string;
  windowStartMs: number;
  conflictTriggered: boolean;
  alternativesKey: string | null;
}) {
  const { activeDetail, bookingDate, windowStartMs, conflictTriggered, alternativesKey } = params;
  const equipment = activeDetail?.equipment ?? null;
  const unavailableSet = buildUnavailableDatesSet(activeDetail);
  const unavailableDates = Array.from(unavailableSet).sort();
  const isSelectedDateUnavailable = unavailableSet.has(bookingDate);
  const hasFreeDateInWindow = equipment
    ? checkHasFreeDateInWindow(equipment.is_available, windowStartMs, unavailableSet)
    : true;
  const needsAlternativesLookup =
    isSelectedDateUnavailable || !equipment?.is_available || !hasFreeDateInWindow;
  const shouldShowAlternatives = Boolean(
    equipment && (needsAlternativesLookup || conflictTriggered)
  );
  const targetAltKey =
    equipment && needsAlternativesLookup ? `${equipment.id}:${bookingDate}` : null;
  const loadingAlternatives = Boolean(targetAltKey && alternativesKey !== targetAltKey);

  return {
    equipment,
    unavailableDates,
    isSelectedDateUnavailable,
    shouldShowAlternatives,
    targetAltKey,
    loadingAlternatives,
  };
}

/** Calculates estimated booking cost from equipment hourly/daily rate and chosen duration. */
export function estimateBookingTotal(
  equipment: EquipmentDetailResponse["equipment"] | null,
  durationType: "hours" | "days",
  durationValue: number
): number {
  if (!equipment) return 0;
  const rate = durationType === "hours" ? equipment.price_per_hour : equipment.price_per_day;
  return rate * durationValue;
}
