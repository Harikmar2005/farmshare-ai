import type { BookingFulfillment, CostBreakdownLineItem, RentalCostBreakdown } from "./types.ts";

export interface CostEstimateInput {
  price_per_hour: number;
  price_per_day: number;
  duration_type: "hours" | "days";
  duration_value: number;
  fulfillment: BookingFulfillment;
  category_slug?: string;
  name?: string;
  distance_km?: number;
  include_operator?: boolean;
  include_fuel?: boolean;
  disclosed_additional_fee_inr?: number;
  participant_count?: number;
}

const MOTORIZED_KEYWORDS = [
  "tractor",
  "harvester",
  "tiller",
  "transplanter",
  "rotavator",
  "truck",
  "diesel",
  "pump",
  "reaper",
];

function isMotorizedMachine(name = "", categorySlug = ""): boolean {
  if (categorySlug === "small-tools" || categorySlug === "irrigation") {
    return name.toLowerCase().includes("diesel") || name.toLowerCase().includes("tiller");
  }
  const combined = `${name} ${categorySlug}`.toLowerCase();
  return MOTORIZED_KEYWORDS.some((kw) => combined.includes(kw));
}

function computeBaseAndSavings(input: CostEstimateInput): {
  baseRental: number;
  equivHours: number;
  multiDaySavings: number;
} {
  const safeDuration = Math.max(1, Math.min(30, Math.round(input.duration_value || 1)));
  const unitRate = input.duration_type === "hours" ? input.price_per_hour : input.price_per_day;
  const baseRental = Math.round(unitRate * safeDuration);
  const equivHours = input.duration_type === "hours" ? safeDuration : safeDuration * 8;
  const hourlyEquivalent = Math.round(input.price_per_hour * equivHours);
  const multiDaySavings =
    input.duration_type === "days" && hourlyEquivalent > baseRental
      ? hourlyEquivalent - baseRental
      : 0;
  return { baseRental, equivHours, multiDaySavings };
}

interface ComputedCharges {
  safeDuration: number;
  distanceKm: number;
  baseRental: number;
  deliveryCharge: number;
  transportCharge: number;
  operatorCharge: number;
  fuelCharge: number;
  disclosedFee: number;
  fuelApplicable: boolean;
}

function buildCostLineItems(input: CostEstimateInput, c: ComputedCharges): CostBreakdownLineItem[] {
  const isDelivery = input.fulfillment === "Delivery";
  const fuelNote = !c.fuelApplicable
    ? "Not applicable for electric / manual tool"
    : input.include_fuel
      ? "Estimated diesel allowance (~₹140/hr equivalent)"
      : "Farmer-provided fuel / pay-at-actuals";

  const items: CostBreakdownLineItem[] = [
    {
      key: "base_rental",
      label: `Base rental (${c.safeDuration} ${input.duration_type})`,
      amount_inr: c.baseRental,
      basis: "Actual listing rate",
      note:
        input.duration_type === "days"
          ? `Listed daily rate ₹${input.price_per_day}/day`
          : `Listed hourly rate ₹${input.price_per_hour}/hr`,
    },
    {
      key: "delivery",
      label: "Village delivery charge",
      amount_inr: c.deliveryCharge,
      basis: "Estimated / optional",
      note: isDelivery
        ? `Estimated door delivery for ~${Math.round(c.distanceKm)} km`
        : "Self-pickup at owner location (₹0)",
    },
    {
      key: "transport",
      label: "Inter-block mobilization / transport",
      amount_inr: c.transportCharge,
      basis: "Estimated / optional",
      note:
        c.transportCharge > 0
          ? "Estimated carrier loading beyond 15 km radius"
          : "No long-distance carrier surcharge",
    },
    {
      key: "operator",
      label: "Skilled operator allowance",
      amount_inr: c.operatorCharge,
      basis: "Estimated / optional",
      note: input.include_operator
        ? "Optional operator estimate (₹120/hr or ₹750/day)"
        : "Not selected (owner operator terms confirmed on acceptance)",
    },
    {
      key: "fuel",
      label: "Estimated fuel consumption",
      amount_inr: c.fuelCharge,
      basis: "Estimated / optional",
      note: fuelNote,
    },
  ];

  if (c.disclosedFee > 0) {
    items.push({
      key: "disclosed_fee",
      label: "Disclosed attachment / prep fee",
      amount_inr: c.disclosedFee,
      basis: "Disclosed fee",
      note: "User-entered or owner-disclosed setup fee",
    });
  }
  return items;
}

/**
 * Calculates a transparent rental cost breakdown distinguishing actual listing rates from estimated charges.
 */
export function calculateRentalCostBreakdown(input: CostEstimateInput): RentalCostBreakdown {
  const safeDuration = Math.max(1, Math.min(30, Math.round(input.duration_value || 1)));
  const distanceKm = Math.max(0, Math.min(250, Number(input.distance_km ?? 8) || 0));
  const participantCount = Math.max(1, Math.min(12, Math.round(input.participant_count ?? 1)));

  const { baseRental, equivHours, multiDaySavings } = computeBaseAndSavings(input);
  const fuelApplicable = isMotorizedMachine(input.name, input.category_slug);

  const deliveryCharge =
    input.fulfillment === "Delivery" ? Math.round(150 + Math.min(distanceKm, 60) * 20) : 0;
  const transportCharge =
    input.fulfillment === "Delivery" && distanceKm > 15 ? Math.round((distanceKm - 15) * 15) : 0;
  const operatorRate = input.duration_type === "hours" ? 120 : 750;
  const operatorCharge = input.include_operator ? Math.round(safeDuration * operatorRate) : 0;
  const fuelCharge = fuelApplicable && input.include_fuel ? Math.round(equivHours * 140) : 0;
  const disclosedFee = Math.max(0, Math.round(input.disclosed_additional_fee_inr ?? 0));

  const lineItems = buildCostLineItems(input, {
    safeDuration,
    distanceKm,
    baseRental,
    deliveryCharge,
    transportCharge,
    operatorCharge,
    fuelCharge,
    disclosedFee,
    fuelApplicable,
  });

  const totalEstimated =
    baseRental + deliveryCharge + transportCharge + operatorCharge + fuelCharge + disclosedFee;

  return {
    base_rental_inr: baseRental,
    delivery_charge_inr: deliveryCharge,
    transport_charge_inr: transportCharge,
    operator_charge_inr: operatorCharge,
    fuel_charge_inr: fuelCharge,
    disclosed_additional_fee_inr: disclosedFee,
    total_estimated_inr: totalEstimated,
    per_participant_inr: Math.ceil(totalEstimated / participantCount),
    participant_count: participantCount,
    multi_day_savings_inr: multiDaySavings,
    fuel_applicable: fuelApplicable,
    operator_optional: true,
    line_items: lineItems,
  };
}

export interface CostComparableMachine {
  id: number;
  name: string;
  district: string;
  price_per_hour: number;
  price_per_day: number;
  category_slug?: string;
  distance_km?: number;
}

export interface ComparedMachineCost {
  id: number;
  name: string;
  district: string;
  distance_km: number;
  breakdown: RentalCostBreakdown;
}

/**
 * Compares estimated rental totals across multiple machines using identical usage parameters.
 */
export function compareEquipmentCosts(
  machines: CostComparableMachine[],
  sharedParams: Omit<
    CostEstimateInput,
    "price_per_hour" | "price_per_day" | "name" | "category_slug" | "distance_km"
  >
): ComparedMachineCost[] {
  return machines
    .map((m) => ({
      id: m.id,
      name: m.name,
      district: m.district,
      distance_km: m.distance_km ?? 8,
      breakdown: calculateRentalCostBreakdown({
        ...sharedParams,
        name: m.name,
        category_slug: m.category_slug,
        price_per_hour: m.price_per_hour,
        price_per_day: m.price_per_day,
        distance_km: m.distance_km ?? 8,
      }),
    }))
    .sort((a, b) => a.breakdown.total_estimated_inr - b.breakdown.total_estimated_inr);
}
