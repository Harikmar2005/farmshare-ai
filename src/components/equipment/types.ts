import type { EquipmentItem } from "../../types.ts";

/** Review entry returned inside an equipment detail payload. */
export interface EquipmentReview {
  id: number;
  farmer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

/** Response payload for GET /api/equipment/:id. */
export interface EquipmentDetailResponse {
  equipment: EquipmentItem;
  blocked_dates: Array<{ blocked_date: string; reason: string }>;
  booked_dates: Array<{ booking_date: string; status: string }>;
  reviews: EquipmentReview[];
}
