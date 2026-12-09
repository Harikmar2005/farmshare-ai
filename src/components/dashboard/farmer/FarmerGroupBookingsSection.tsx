import { Users } from "lucide-react";

import { formatInr } from "../../../lib/formatters.ts";
import type { GroupBookingRecord } from "../../../types.ts";
import { Button } from "../../ui/Button.tsx";
import { StatusPill } from "../../ui/StatusPill.tsx";

export interface FarmerGroupBookingsSectionProps {
  currentUserId: number;
  groupBookings: GroupBookingRecord[];
  onRespond: (groupId: number, decision: "Accepted" | "Declined" | "Cancelled") => Promise<void>;
  onCancelGroup: (groupId: number) => Promise<void>;
}

interface GroupBookingRowProps {
  gb: GroupBookingRecord;
  currentUserId: number;
  onRespond: (groupId: number, decision: "Accepted" | "Declined" | "Cancelled") => Promise<void>;
  onCancelGroup: (groupId: number) => Promise<void>;
}

interface GroupBookingActionsProps {
  gb: GroupBookingRecord;
  isOrganizer: boolean;
  isModifiable: boolean;
  needsResponse: boolean;
  myStatus?: string;
  onRespond: (groupId: number, decision: "Accepted" | "Declined" | "Cancelled") => Promise<void>;
  onCancelGroup: (groupId: number) => Promise<void>;
}

function GroupBookingActions({
  gb,
  isOrganizer,
  isModifiable,
  needsResponse,
  myStatus,
  onRespond,
  onCancelGroup,
}: GroupBookingActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {isModifiable && needsResponse && (
        <Button type="button" size="xs" onClick={() => void onRespond(gb.id, "Accepted")}>
          {myStatus ? "Accept Share" : "Join Group"}
        </Button>
      )}
      {myStatus === "Invited" && gb.status === "Open" && (
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() => void onRespond(gb.id, "Declined")}
        >
          Decline
        </Button>
      )}
      {isModifiable && myStatus === "Accepted" && !isOrganizer && (
        <Button
          type="button"
          variant="danger"
          size="xs"
          onClick={() => void onRespond(gb.id, "Cancelled")}
        >
          Leave Group
        </Button>
      )}
      {isOrganizer && isModifiable && (
        <Button type="button" variant="danger" size="xs" onClick={() => void onCancelGroup(gb.id)}>
          Cancel Group
        </Button>
      )}
    </div>
  );
}

function GroupBookingRow({ gb, currentUserId, onRespond, onCancelGroup }: GroupBookingRowProps) {
  const myPart = gb.participants.find((p) => p.farmer_id === currentUserId);
  const isOrganizer = gb.organizer_farmer_id === currentUserId;
  const isModifiable = gb.status === "Open" || gb.status === "Ready";
  const needsResponse = !myPart || myPart.status === "Invited" || myPart.status === "Declined";

  return (
    <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{gb.equipment_name}</span>
          <StatusPill status={gb.status} />
        </div>
        <div className="text-xs text-slate-600 font-mono tabular-nums">
          {gb.booking_date} · {gb.duration_value} {gb.duration_type} · Total{" "}
          {formatInr(gb.estimated_total)} · Quorum {gb.accepted_count}/{gb.min_participants}{" "}
          accepted
        </div>
        <div className="text-xs text-slate-700">
          Organizer: {gb.organizer_name} · {gb.district} ·{" "}
          {gb.participants.map((p) => `${p.farmer_name} (${p.status})`).join(", ")}
        </div>
      </div>

      <GroupBookingActions
        gb={gb}
        isOrganizer={isOrganizer}
        isModifiable={isModifiable}
        needsResponse={needsResponse}
        myStatus={myPart?.status}
        onRespond={onRespond}
        onCancelGroup={onCancelGroup}
      />
    </div>
  );
}

/**
 * Displays farmer community group bookings with quorum tracking, participant shares, and actions.
 */
export function FarmerGroupBookingsSection({
  currentUserId,
  groupBookings,
  onRespond,
  onCancelGroup,
}: FarmerGroupBookingsSectionProps) {
  if (groupBookings.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Users className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900">
          Community Group Bookings ({groupBookings.length})
        </h2>
      </div>

      <div className="divide-y divide-slate-100">
        {groupBookings.map((gb) => (
          <GroupBookingRow
            key={gb.id}
            gb={gb}
            currentUserId={currentUserId}
            onRespond={onRespond}
            onCancelGroup={onCancelGroup}
          />
        ))}
      </div>
    </div>
  );
}
