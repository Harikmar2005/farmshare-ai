import type {
  BOOKING_STATUSES,
  DISPUTE_CATEGORIES,
  DISPUTE_STATUSES,
  DOC_VERIFICATION_STATUSES,
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_STATUSES,
  FULFILLMENT_OPTIONS,
  GROUP_BOOKING_STATUSES,
  GROUP_PARTICIPANT_STATUSES,
  INTENDED_USE_OPTIONS,
  USER_ROLES,
} from "./constants.ts";

export type UserRole = (typeof USER_ROLES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type EquipmentCondition = (typeof EQUIPMENT_CONDITIONS)[number];
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];
export type BookingFulfillment = (typeof FULFILLMENT_OPTIONS)[number];
export type IntendedUse = (typeof INTENDED_USE_OPTIONS)[number];
export type GroupBookingStatus = (typeof GROUP_BOOKING_STATUSES)[number];
export type GroupParticipantStatus = (typeof GROUP_PARTICIPANT_STATUSES)[number];
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];
export type DisputeCategory = (typeof DISPUTE_CATEGORIES)[number];
export type DocVerificationStatus = (typeof DOC_VERIFICATION_STATUSES)[number];

export interface ScoreBreakdown {
  activity: number;
  crop: number;
  specs_fit: number;
  distance: number;
  availability: number;
  budget: number;
  condition_rating: number;
}

export interface CostBreakdownLineItem {
  key: "base_rental" | "delivery" | "transport" | "operator" | "fuel" | "disclosed_fee";
  label: string;
  amount_inr: number;
  basis: "Actual listing rate" | "Estimated / optional" | "Disclosed fee";
  note: string;
}

export interface RentalCostBreakdown {
  base_rental_inr: number;
  delivery_charge_inr: number;
  transport_charge_inr: number;
  operator_charge_inr: number;
  fuel_charge_inr: number;
  disclosed_additional_fee_inr: number;
  total_estimated_inr: number;
  per_participant_inr: number;
  participant_count: number;
  multi_day_savings_inr: number;
  fuel_applicable: boolean;
  operator_optional: boolean;
  line_items: CostBreakdownLineItem[];
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
