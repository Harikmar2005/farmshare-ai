import { AlertTriangle } from "lucide-react";
import type { FormEvent } from "react";

import { DISPUTE_CATEGORIES } from "../../../../shared/constants.ts";
import type { BookingDisputeRecord } from "../../../types.ts";
import { Button } from "../../ui/Button.tsx";
import { StatusPill } from "../../ui/StatusPill.tsx";

export interface FarmerDisputesSectionProps {
  disputes: BookingDisputeRecord[];
  disputeBookingId: number | null;
  disputeCategory: string;
  onDisputeCategoryChange: (cat: string) => void;
  disputeDescription: string;
  onDisputeDescriptionChange: (desc: string) => void;
  onCancelDisputeForm: () => void;
  onSubmitDispute: (e: FormEvent) => Promise<void>;
}

/** Displays booking dispute submission form and active/resolved dispute tickets for the farmer. */
export function FarmerDisputesSection({
  disputes,
  disputeBookingId,
  disputeCategory,
  onDisputeCategoryChange,
  disputeDescription,
  onDisputeDescriptionChange,
  onCancelDisputeForm,
  onSubmitDispute,
}: FarmerDisputesSectionProps) {
  if (!disputeBookingId && disputes.length === 0) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900">
          Booking Disputes & Support ({disputes.length})
        </h2>
      </div>

      {disputeBookingId && (
        <form
          id="farmer-dispute-form"
          onSubmit={(e) => void onSubmitDispute(e)}
          className="p-4 bg-[#F8FAF5] border border-slate-200 rounded-lg space-y-3"
        >
          <div className="text-xs font-semibold text-slate-900">
            Raise Dispute for Booking #{disputeBookingId}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="dispute-category"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Dispute Category
              </label>
              <select
                id="dispute-category"
                value={disputeCategory}
                onChange={(e) => onDisputeCategoryChange(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                {DISPUTE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="dispute-description"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Issue Details
              </label>
              <input
                id="dispute-description"
                type="text"
                required
                minLength={8}
                value={disputeDescription}
                onChange={(e) => onDisputeDescriptionChange(e.target.value)}
                placeholder="Describe machine arrival delay, breakdown, or billing mismatch..."
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="xs">
              Submit Dispute Ticket
            </Button>
            <Button type="button" variant="ghost" size="xs" onClick={onCancelDisputeForm}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {disputes.length > 0 && (
        <div className="divide-y divide-slate-100">
          {disputes.map((d) => (
            <div
              key={d.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-slate-900">
                  {d.equipment_name} · {d.booking_date} · {d.category}
                </div>
                <p className="text-slate-700">{d.description}</p>
                {d.resolution_note && (
                  <p className="text-[#14532D] font-medium">Resolution: {d.resolution_note}</p>
                )}
              </div>
              <StatusPill status={d.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
