import { Users } from "lucide-react";

import { formatInr } from "../../lib/formatters.ts";
import type { GroupBookingRecord } from "../../types.ts";
import { Button } from "../ui/Button.tsx";
import { StatusPill } from "../ui/StatusPill.tsx";

export interface OwnerGroupBookingsPanelProps {
  groupBookings: GroupBookingRecord[];
  onGroupAction: (groupId: number, action: "confirm" | "cancel") => Promise<void>;
}

/** Displays farmer community group bookings for owner confirmation once quorum is reached. */
export function OwnerGroupBookingsPanel({
  groupBookings,
  onGroupAction,
}: OwnerGroupBookingsPanelProps) {
  if (groupBookings.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Users className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900">
          Community Group Requests ({groupBookings.length})
        </h2>
      </div>
      <div className="divide-y divide-slate-100">
        {groupBookings.map((gb) => (
          <div
            key={gb.id}
            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{gb.equipment_name}</span>
                <StatusPill status={gb.status} />
              </div>
              <div className="text-slate-600 font-mono tabular-nums">
                {gb.booking_date} · {gb.duration_value} {gb.duration_type} ·{" "}
                {formatInr(gb.estimated_total)} · Quorum {gb.accepted_count}/{gb.min_participants}{" "}
                accepted
              </div>
              <div className="text-slate-600">
                Organizer: {gb.organizer_name} ·{" "}
                {gb.participants.map((p) => p.farmer_name).join(", ")}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {gb.status === "Ready" && (
                <Button size="xs" onClick={() => void onGroupAction(gb.id, "confirm")}>
                  Confirm Group
                </Button>
              )}
              {(gb.status === "Open" || gb.status === "Ready") && (
                <Button
                  size="xs"
                  variant="danger"
                  onClick={() => void onGroupAction(gb.id, "cancel")}
                >
                  Cancel
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
