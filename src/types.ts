import type {
  BookingFulfillment,
  BookingStatus,
  CostBreakdownLineItem,
  DisputeCategory,
  DisputeStatus,
  DocVerificationStatus,
  EquipmentCondition,
  EquipmentStatus,
  GroupBookingStatus,
  GroupParticipantStatus,
  IntendedUse,
  PaginationMeta,
  RentalCostBreakdown,
  ScoreBreakdown,
  UserRole,
} from "../shared/types.ts";

export type {
  BookingFulfillment,
  BookingStatus,
  CostBreakdownLineItem,
  DisputeCategory,
  DisputeStatus,
  DocVerificationStatus,
  EquipmentCondition,
  EquipmentStatus,
  GroupBookingStatus,
  GroupParticipantStatus,
  IntendedUse,
  PaginationMeta,
  RentalCostBreakdown,
  ScoreBreakdown,
  UserRole,
};

export interface FarmerProfile {
  id: number;
  user_id: number;
  village: string;
  town: string;
  district: string;
  latitude: number;
  longitude: number;
  farm_size_acres: number;
  primary_crops: string;
  soil_type: string;
  irrigation_source: string;
}

export interface OwnerProfile {
  id: number;
  user_id: number;
  business_name: string;
  village: string;
  town: string;
  district: string;
  latitude: number;
  longitude: number;
  verification_status: "pending" | "verified" | "rejected";
  rating_avg: number;
  total_reviews: number;
  years_experience: number;
}

export interface UserAccount {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  language_pref: string;
  is_demo: number;
  is_active: number;
  profile: FarmerProfile | OwnerProfile | null;
}

export interface DemoAccountSummary {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  farmer_district?: string;
  primary_crops?: string;
  farm_size_acres?: number;
  business_name?: string;
  owner_district?: string;
  verification_status?: string;
}

export interface EquipmentCategory {
  id: number;
  slug: string;
  name: string;
  tamil_name: string;
  description: string;
  icon_key: string;
  equipment_count: number;
}

export interface EquipmentItem {
  id: number;
  owner_id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  category_tamil_name?: string;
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
  specifications: Record<string, string>;
  suitable_crops: string[];
  suitable_activities: string[];
  is_available: boolean;
  status: EquipmentStatus;
  is_demo: boolean;
  owner_name: string;
  business_name: string;
  verification_status: string;
  doc_reference?: string;
  doc_verification_status?: DocVerificationStatus;
  rating_avg: number;
  total_reviews: number;
  distance_km?: number;
}

export interface EquipmentAlternative {
  id: number;
  name: string;
  tamil_name: string;
  category_id: number;
  category_name: string;
  district: string;
  town: string;
  village: string;
  price_per_hour: number;
  price_per_day: number;
  condition: string;
  distance_km: number;
  next_available_date: string;
  image_url: string;
  business_name: string;
  rating_avg: number;
}

export interface BookingRecord {
  id: number;
  equipment_id: number;
  farmer_id: number;
  owner_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  total_price: number;
  cost_breakdown?: RentalCostBreakdown | null;
  cost_breakdown_json?: string | null;
  payment_sandbox_status?: string;
  payment_sandbox_ref?: string | null;
  fulfillment?: BookingFulfillment;
  delivery_village?: string | null;
  intended_use?: string | null;
  notes: string;
  status: BookingStatus;
  is_simulated: number;
  created_at: string;
  equipment_name: string;
  equipment_tamil_name?: string;
  image_url?: string;
  district?: string;
  town?: string;
  farmer_name: string;
  farmer_phone?: string | null;
  owner_name: string;
  owner_phone?: string | null;
  owner_business?: string;
  has_review?: number;
}

export type {
  ActivityPlanBudgetAnalysis,
  AuditLogRecord,
  BookingDisputeRecord,
  GroupBookingRecord,
  GroupParticipantRecord,
  NearbyFarmerSummary,
  WeatherForecastAdvisory,
} from "./extendedTypes.ts";

export interface AiRecommendationItem {
  equipment_id: number;
  name: string;
  tamil_name: string;
  category_name: string;
  image_url: string;
  image_kind: string;
  district: string;
  town: string;
  owner_business: string;
  rating_avg: number;
  condition: string;
  price_per_hour: number;
  price_per_day: number;
  estimated_cost: number;
  estimated_duration_label: string;
  distance_km: number;
  available: boolean;
  match_score: number;
  score_breakdown?: ScoreBreakdown;
  reason: string;
  is_demo: boolean;
}

export interface ActivityPlanStep {
  stage: number;
  equipment_type: string;
  requirement: "Required" | "Optional";
  purpose: string;
  estimated_hours: number;
  estimated_cost: number;
  matching_listings: Array<{
    id: number;
    name: string;
    tamil_name: string;
    district: string;
    price_per_hour: number;
    price_per_day: number;
    image_url: string;
    distance_km: number;
    available_on_date?: boolean;
  }>;
  alternatives?: Array<{
    id: number;
    name: string;
    tamil_name: string;
    district: string;
    price_per_hour: number;
    price_per_day: number;
    image_url: string;
    distance_km: number;
    available_on_date?: boolean;
  }>;
}

/** Runtime type guard narrowing UserAccount.profile to FarmerProfile. */
export function isFarmerProfile(
  profile: FarmerProfile | OwnerProfile | null | undefined
): profile is FarmerProfile {
  return Boolean(profile && typeof profile === "object" && "farm_size_acres" in profile);
}
