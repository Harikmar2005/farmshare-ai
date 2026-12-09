import type { AuditLogRecord, BookingDisputeRecord, BookingRecord } from "../../../types.ts";

export type AdminTab =
  "verifications" | "reports" | "disputes" | "equipment" | "users" | "bookings" | "audit";

/** Admin dashboard overview response payload. */
export interface AdminOverviewData {
  stats: {
    total_farmers: number;
    total_owners: number;
    total_equipment: number;
    total_bookings: number;
    pending_verifications: number;
    open_reports: number;
    open_disputes?: number;
  };
  users: Array<{
    id: number;
    full_name: string;
    email: string;
    role: string;
    is_demo: number;
    is_active: number;
  }>;
  verifications: Array<{
    owner_user_id: number;
    full_name: string;
    business_name: string;
    district: string;
    document_ref: string;
    notes: string;
    status: string;
  }>;
  reports: Array<{
    id: number;
    equipment_name: string;
    district: string;
    reporter_name: string;
    reason: string;
    details: string;
    status: string;
  }>;
  disputes?: BookingDisputeRecord[];
  audit_logs?: AuditLogRecord[];
  equipment: Array<{
    id: number;
    name: string;
    category_name: string;
    owner_name: string;
    district: string;
    price_per_hour: number;
    status: string;
    doc_reference?: string;
    doc_verification_status?: string;
  }>;
  bookings: BookingRecord[];
  category_breakdown: Array<{ name: string; count: number }>;
}
