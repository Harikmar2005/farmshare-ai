import { Users } from "lucide-react";

import { formatInr } from "../../lib/formatters.ts";
import type { NearbyFarmerSummary } from "../../types.ts";

/** Props for GroupBookingFields enabling multi-farmer shared equipment booking setup. */
export interface GroupBookingFieldsProps {
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  minParticipants: number;
  onMinParticipantsChange: (count: number) => void;
  nearbyFarmers: NearbyFarmerSummary[];
  selectedFarmerIds: number[];
  onToggleFarmerId: (farmerId: number) => void;
  totalEstimatedInr: number;
}

/**
 * Collapsible section in BookingForm allowing a farmer to start a community shared rental.
 */
export function GroupBookingFields({
  enabled,
  onToggleEnabled,
  minParticipants,
  onMinParticipantsChange,
  nearbyFarmers,
  selectedFarmerIds,
  onToggleFarmerId,
  totalEstimatedInr,
}: GroupBookingFieldsProps) {
  const effectiveCount = Math.max(minParticipants, selectedFarmerIds.length + 1);
  const perFarmerInr = Math.ceil(totalEstimatedInr / effectiveCount);

  return (
    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5">
      <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
          Share Cost as Community Group Booking
        </span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
          className="rounded border-slate-300 text-[#15803D]"
        />
      </label>

      {enabled && (
        <div className="pt-2 border-t border-slate-100 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="group-min-participants" className="text-slate-700 font-medium">
              Minimum farmers required (quorum)
            </label>
            <input
              id="group-min-participants"
              type="number"
              min={2}
              max={10}
              value={minParticipants}
              onChange={(e) =>
                onMinParticipantsChange(Math.max(2, Math.min(10, Number(e.target.value) || 2)))
              }
              className="w-16 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums text-right"
            />
          </div>

          <div className="p-2 rounded bg-[#DCFCE7] text-[#14532D] font-mono tabular-nums text-[11px]">
            Est. share per farmer ({effectiveCount} farmers): {formatInr(perFarmerInr)}
          </div>

          {nearbyFarmers.length > 0 && (
            <fieldset className="space-y-1.5">
              <legend className="text-[11px] font-medium text-slate-600">
                Invite nearby farmers (optional — open to district farmers too)
              </legend>
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {nearbyFarmers.map((f) => (
                  <label
                    key={f.id}
                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700 cursor-pointer"
                  >
                    <span className="truncate">
                      {f.full_name} ({f.town} · {f.farm_size_acres} ac)
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedFarmerIds.includes(f.id)}
                      onChange={() => onToggleFarmerId(f.id)}
                      className="rounded border-slate-300 text-[#15803D]"
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}
