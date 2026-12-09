import type { BookingStatus } from "../types.ts";

export const VALID_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Pending: ["Accepted", "Rejected", "Cancelled"],
  Accepted: ["Completed", "Cancelled"],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

export interface RawBookingContactRow {
  farmer_id: number;
  owner_id: number;
  status: BookingStatus;
  raw_farmer_phone?: string | null;
  raw_owner_phone?: string | null;
  [key: string]: unknown;
}

/**
 * Masks farmer/owner phone numbers unless the booking is Accepted/Completed for a participant or viewed by an admin.
 */
export function sanitizeBookingPhones<T extends RawBookingContactRow>(
  row: T,
  user: { id: number; role: "farmer" | "owner" | "admin" }
) {
  const { raw_farmer_phone, raw_owner_phone, ...rest } = row;
  const isAcceptedOrCompleted = row.status === "Accepted" || row.status === "Completed";

  if (user.role === "admin") {
    return {
      ...rest,
      owner_phone: raw_owner_phone ?? null,
      farmer_phone: raw_farmer_phone ?? null,
    };
  }

  return {
    ...rest,
    owner_phone:
      row.farmer_id === user.id && isAcceptedOrCompleted ? (raw_owner_phone ?? null) : null,
    farmer_phone:
      row.owner_id === user.id && isAcceptedOrCompleted ? (raw_farmer_phone ?? null) : null,
  };
}
