import type {
  BOOKING_STATUSES,
  EQUIPMENT_CONDITIONS,
  EQUIPMENT_STATUSES,
  FULFILLMENT_OPTIONS,
  INTENDED_USE_OPTIONS,
  USER_ROLES,
} from "./constants.ts";

export type UserRole = (typeof USER_ROLES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type EquipmentCondition = (typeof EQUIPMENT_CONDITIONS)[number];
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];
export type BookingFulfillment = (typeof FULFILLMENT_OPTIONS)[number];
export type IntendedUse = (typeof INTENDED_USE_OPTIONS)[number];

export interface ScoreBreakdown {
  activity: number;
  crop: number;
  specs_fit: number;
  distance: number;
  availability: number;
  budget: number;
  condition_rating: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
