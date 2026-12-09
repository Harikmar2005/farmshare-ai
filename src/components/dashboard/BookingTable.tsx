import { Check, X as XIcon } from "lucide-react";

import { formatInr } from "../../lib/formatters.ts";
import type { BookingRecord } from "../../types.ts";
import { StatusPill } from "../ui/StatusPill.tsx";

/** Props for the read-only booking history table. */
export interface BookingTableProps {
  /** List of bookings to display. */
  bookings: BookingRecord[];
  /** Whether to include the owner column in the table. */
  showOwner?: boolean;
}

/** Read-only booking table displaying machine, farmer/owner, fulfillment, and status pill. */
export function BookingTable({ bookings, showOwner = true }: BookingTableProps) {
  if (bookings.length === 0) {
    return (
      <p className="text-xs text-slate-600">
        No bookings recorded yet. Once farmers request machinery, status history appears here.
      </p>
    );
  }

  return (
    <table className="w-full text-left text-xs">
      <thead className="border-b border-slate-200 text-slate-600">
        <tr>
          <th className="py-2 pr-4 font-medium">Equipment</th>
          <th className="py-2 pr-4 font-medium">Farmer</th>
          {showOwner && <th className="py-2 pr-4 font-medium">Owner</th>}
          <th className="py-2 pr-4 font-medium">Date</th>
          <th className="py-2 pr-4 font-medium">Fulfillment</th>
          <th className="py-2 pr-4 font-medium">Intended Use</th>
          <th className="py-2 pr-4 font-medium text-right">Total</th>
          <th className="py-2 text-right font-medium">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {bookings.map((b) => (
          <tr key={b.id}>
            <td className="py-3 pr-4 font-semibold text-slate-900">{b.equipment_name}</td>
            <td className="py-3 pr-4 text-slate-600">{b.farmer_name}</td>
            {showOwner && <td className="py-3 pr-4 text-slate-600">{b.owner_name}</td>}
            <td className="py-3 pr-4 font-mono tabular-nums">{b.booking_date}</td>
            <td className="py-3 pr-4 text-slate-700">
              {b.fulfillment || "Pickup"}
              {b.fulfillment === "Delivery" && b.delivery_village ? ` (${b.delivery_village})` : ""}
            </td>
            <td className="py-3 pr-4 text-slate-700">{b.intended_use || "—"}</td>
            <td className="py-3 pr-4 text-right font-mono tabular-nums">
              {formatInr(b.total_price)}
            </td>
            <td className="py-3 text-right">
              <StatusPill status={b.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Props for the owner interactive booking request list. */
export interface OwnerBookingListProps {
  /** Booking requests and active rentals belonging to the owner. */
  bookings: BookingRecord[];
  /** Callback to accept, reject, or complete a booking request. */
  onDecision: (bookingId: number, status: "Accepted" | "Rejected" | "Completed") => void;
}

/** Interactive owner booking request list with Accept, Reject, and Complete workflow actions. */
export function OwnerBookingList({ bookings, onDecision }: OwnerBookingListProps) {
  if (bookings.length === 0) {
    return <p className="text-xs text-slate-600">No booking requests yet.</p>;
  }

  return (
    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
      {bookings.map((b) => (
        <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900">{b.equipment_name}</div>
            <div className="text-xs text-slate-600">
              Farmer: {b.farmer_name} ·{" "}
              <span className="font-mono tabular-nums">
                {b.booking_date} · {b.duration_value} {b.duration_type} · {formatInr(b.total_price)}
              </span>
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              {b.fulfillment || "Pickup"}
              {b.fulfillment === "Delivery" && b.delivery_village ? ` (${b.delivery_village})` : ""}
              {b.intended_use ? ` · ${b.intended_use}` : ""}
              {b.farmer_phone ? ` · ${b.farmer_phone}` : ""}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={b.status} />
            {b.status === "Pending" && (
              <>
                <button
                  type="button"
                  onClick={() => onDecision(b.id, "Accepted")}
                  className="p-1.5 bg-[#DCFCE7] text-[#14532D] rounded-md cursor-pointer"
                  title="Accept Request"
                  aria-label={`Accept booking request for ${b.equipment_name}`}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDecision(b.id, "Rejected")}
                  className="p-1.5 bg-red-50 text-red-700 rounded-md cursor-pointer"
                  title="Reject Request"
                  aria-label={`Reject booking request for ${b.equipment_name}`}
                >
                  <XIcon className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            )}
            {b.status === "Accepted" && (
              <button
                type="button"
                onClick={() => onDecision(b.id, "Completed")}
                className="px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-md cursor-pointer"
              >
                Mark Completed
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
