import { useEffect, useState } from "react";

import { calculateRentalCostBreakdown } from "../../../shared/costEstimator.ts";
import { apiFetch, isAbortError } from "../../lib/api.ts";
import type { EquipmentItem, NearbyFarmerSummary, UserAccount } from "../../types.ts";

interface UseBookingCostAndGroupParams {
  equipment: EquipmentItem | null;
  user: UserAccount | null;
  durationType: "hours" | "days";
  durationValue: number;
  fulfillment: "Pickup" | "Delivery";
}

/**
 * Manages itemized rental cost options and community group booking state for a selected listing.
 */
export function useBookingCostAndGroup({
  equipment,
  user,
  durationType,
  durationValue,
  fulfillment,
}: UseBookingCostAndGroupParams) {
  const [includeOperator, setIncludeOperator] = useState(false);
  const [includeFuel, setIncludeFuel] = useState(false);
  const [disclosedFee, setDisclosedFee] = useState(0);

  const [groupEnabled, setGroupEnabled] = useState(false);
  const [minParticipants, setMinParticipants] = useState(2);
  const [nearbyFarmers, setNearbyFarmers] = useState<NearbyFarmerSummary[]>([]);
  const [selectedFarmerIds, setSelectedFarmerIds] = useState<number[]>([]);

  useEffect(() => {
    if (!groupEnabled || !equipment || !user || user.role !== "farmer") return;
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<{ farmers: NearbyFarmerSummary[] }>(
      `/api/farmers/nearby?district=${encodeURIComponent(equipment.district)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!cancelled) setNearbyFarmers(res.farmers || []);
      })
      .catch((err) => {
        if (!cancelled && !isAbortError(err)) setNearbyFarmers([]);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [groupEnabled, equipment, user]);

  const toggleFarmerId = (id: number) => {
    setSelectedFarmerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const breakdown = calculateRentalCostBreakdown({
    name: equipment?.name,
    category_slug: equipment?.category_slug,
    price_per_hour: equipment?.price_per_hour ?? 0,
    price_per_day: equipment?.price_per_day ?? 0,
    duration_type: durationType,
    duration_value: durationValue,
    fulfillment,
    distance_km: equipment?.distance_km ?? 8,
    include_operator: includeOperator,
    include_fuel: includeFuel,
    disclosed_additional_fee_inr: disclosedFee,
    participant_count: groupEnabled ? Math.max(minParticipants, selectedFarmerIds.length + 1) : 1,
  });

  return {
    includeOperator,
    setIncludeOperator,
    includeFuel,
    setIncludeFuel,
    disclosedFee,
    setDisclosedFee,
    breakdown,
    groupEnabled,
    setGroupEnabled,
    minParticipants,
    setMinParticipants,
    nearbyFarmers,
    selectedFarmerIds,
    toggleFarmerId,
  };
}
