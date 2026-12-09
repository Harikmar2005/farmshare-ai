import type {
  BookingFulfillment,
  DisputeStatus,
  GroupBookingStatus,
  GroupParticipantStatus,
} from "../shared/types.ts";

export interface WeatherForecastAdvisory {
  available: boolean;
  district: string;
  date: string;
  summary: string;
  condition_label: string;
  precipitation_probability_pct: number | null;
  precipitation_mm: number | null;
  temp_min_c: number | null;
  temp_max_c: number | null;
  wind_max_kmh: number | null;
  warnings: string[];
  advisory_note: string;
  source: string;
}

export interface NearbyFarmerSummary {
  id: number;
  full_name: string;
  district: string;
  town: string;
  village: string;
  farm_size_acres: number;
  primary_crops: string;
}

export interface GroupParticipantRecord {
  id: number;
  group_booking_id: number;
  farmer_id: number;
  allocated_share_inr: number;
  contribution_inr: number;
  status: GroupParticipantStatus;
  responded_at: string | null;
  farmer_name: string;
  village?: string | null;
  district?: string | null;
}

export interface GroupBookingRecord {
  id: number;
  equipment_id: number;
  organizer_farmer_id: number;
  owner_id: number;
  booking_date: string;
  duration_type: "hours" | "days";
  duration_value: number;
  estimated_total: number;
  fulfillment: BookingFulfillment;
  delivery_village?: string | null;
  intended_use?: string | null;
  min_participants: number;
  notes: string;
  status: GroupBookingStatus;
  equipment_name: string;
  district: string;
  town: string;
  organizer_name: string;
  owner_name: string;
  owner_business: string;
  accepted_count: number;
  total_contributed_inr: number;
  participants: GroupParticipantRecord[];
  created_at: string;
}

export interface BookingDisputeRecord {
  id: number;
  booking_id: number;
  reporter_user_id: number;
  category: string;
  description: string;
  status: DisputeStatus;
  resolution_note: string;
  resolved_by: number | null;
  created_at: string;
  booking_date: string;
  total_price: number;
  equipment_name: string;
  reporter_name: string;
  farmer_name: string;
  owner_name: string;
}

export interface AuditLogRecord {
  id: number;
  actor_user_id: number | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details_json: string;
  created_at: string;
}

export interface ActivityPlanBudgetAnalysis {
  budget_provided_inr: number;
  fits_required_budget: boolean;
  fits_full_budget: boolean;
  difference_required_inr: number;
  status_label: string;
}
