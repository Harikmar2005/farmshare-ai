import type {
  BookingFulfillment,
  BookingStatus,
  DisputeCategory,
  DisputeStatus,
  DocVerificationStatus,
  EquipmentCondition,
  EquipmentStatus,
  GroupBookingStatus,
  IntendedUse,
  PaginationMeta,
  ScoreBreakdown,
  UserRole,
} from "../shared/types.ts";

export type {
  BookingFulfillment,
  BookingStatus,
  DisputeCategory,
  DisputeStatus,
  DocVerificationStatus,
  EquipmentCondition,
  EquipmentStatus,
  GroupBookingStatus,
  IntendedUse,
  PaginationMeta,
  ScoreBreakdown,
  UserRole,
};

export interface UserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: UserRole;
  language_pref: string;
  is_demo: number;
  is_active: number;
  token_version: number;
  created_at: string;
}

export interface SafeUserRow {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  language_pref: string;
  is_demo: number;
  is_active: number;
  created_at: string;
}

export interface EquipmentQueryRow {
  id: number;
  owner_id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  category_tamil_name: string;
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
  condition: EquipmentCondition;
  specifications_json: string;
  suitable_crops_json: string;
  suitable_activities_json: string;
  is_available: number;
  status: EquipmentStatus;
  is_demo: number;
  doc_reference?: string;
  doc_verification_status?: DocVerificationStatus;
  owner_name: string;
  business_name: string;
  verification_status: string;
  rating_avg: number;
  total_reviews: number;
}

export interface BookingRow {
  id: number;
  equipment_id: number;
  farmer_id: number;
  owner_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  total_price: number;
  cost_breakdown_json?: string | null;
  payment_sandbox_status?: string;
  payment_sandbox_ref?: string | null;
  fulfillment: BookingFulfillment;
  delivery_village: string | null;
  intended_use: string | null;
  notes: string;
  status: BookingStatus;
  is_simulated: number;
  created_at: string;
  updated_at: string;
}
