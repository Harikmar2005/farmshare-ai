import { Phone } from "lucide-react";
import type { FormEvent } from "react";

import { formatInr, formatPhoneHref } from "../../../lib/formatters.ts";
import type { BookingRecord } from "../../../types.ts";
import type { AppSection } from "../../Navbar.tsx";
import { Button } from "../../ui/Button.tsx";

/** Props for FarmerBookingsSection displaying upcoming bookings, contact privacy, and history reviews. */
export interface FarmerBookingsSectionProps {
  loading: boolean;
  upcoming: BookingRecord[];
  history: BookingRecord[];
  onNavigate: (section: AppSection) => void;
  onCancelBooking: (id: number) => Promise<void>;
  reviewBookingId: number | null;
  onOpenReview: (id: number | null) => void;
  reviewRating: number;
  onReviewRatingChange: (rating: number) => void;
  reviewComment: string;
  onReviewCommentChange: (comment: string) => void;
  onSubmitReview: (e: FormEvent) => Promise<void>;
  onOpenDispute?: (bookingId: number) => void;
}

/** Renders upcoming farmer bookings with accepted owner contact reveal and booking history reviews. */
export function FarmerBookingsSection({
  loading,
  upcoming,
  history,
  onNavigate,
  onCancelBooking,
  reviewBookingId,
  onOpenReview,
  reviewRating,
  onReviewRatingChange,
  reviewComment,
  onReviewCommentChange,
  onSubmitReview,
  onOpenDispute,
}: FarmerBookingsSectionProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Upcoming Bookings ({upcoming.length})
        </h2>
        {loading ? (
          <p className="text-xs text-slate-600">Loading...</p>
        ) : upcoming.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-slate-600">
              No upcoming bookings yet. Browse nearby listings or use AI Matcher to schedule
              machinery for your crop stage.
            </p>
            <Button variant="soft" onClick={() => onNavigate("marketplace")}>
              Browse Equipment Marketplace
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {upcoming.map((b) => {
              const isAccepted = b.status === "Accepted";
              const dialHref = b.owner_phone ? formatPhoneHref(b.owner_phone) : "";
              return (
                <div key={b.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {b.equipment_name}
                    </div>
                    <div className="text-xs text-slate-600 font-mono tabular-nums">
                      {b.booking_date} · {b.duration_value} {b.duration_type} ·{" "}
                      {formatInr(b.total_price)} · {b.status}
                    </div>
                    <div className="text-xs text-slate-600">
                      {b.fulfillment || "Pickup"}
                      {b.fulfillment === "Delivery" && b.delivery_village
                        ? ` (${b.delivery_village})`
                        : ""}
                      {b.intended_use ? ` · ${b.intended_use}` : ""}
                    </div>
                    {isAccepted ? (
                      <div className="text-xs text-slate-700 flex flex-wrap items-center gap-2 pt-0.5">
                        <span className="font-medium text-slate-900">{b.owner_name}</span>
                        {b.owner_business && (
                          <span className="text-slate-600">· {b.owner_business}</span>
                        )}
                        {b.owner_phone && (
                          <>
                            <span className="font-mono tabular-nums text-slate-800">
                              · {b.owner_phone}
                            </span>
                            <a
                              href={dialHref}
                              aria-label={`Call ${b.owner_name} at ${b.owner_phone}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] font-semibold"
                            >
                              <Phone className="w-3 h-3" aria-hidden="true" />
                              Call
                            </a>
                          </>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Contact shown after the owner accepts your request
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={() => void onCancelBooking(b.id)}
                      className="px-3 py-1.5 font-medium"
                    >
                      Cancel
                    </Button>
                    {isAccepted && onOpenDispute && (
                      <button
                        type="button"
                        onClick={() => onOpenDispute(b.id)}
                        className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                      >
                        Raise Dispute
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Booking History & Reviews ({history.length})
        </h2>
        {history.length === 0 ? (
          <div className="space-y-3 py-2">
            <p className="text-xs text-slate-600">
              Completed and cancelled bookings appear here so you can rate verified equipment
              owners.
            </p>
            <Button variant="secondary" onClick={() => onNavigate("activity-guide")}>
              Plan Crop Activity Stages
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((b) => (
              <div key={b.id} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {b.equipment_name}
                    </div>
                    <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                      {b.booking_date} · {formatInr(b.total_price)} · {b.status}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {b.fulfillment || "Pickup"}
                      {b.fulfillment === "Delivery" && b.delivery_village
                        ? ` (${b.delivery_village})`
                        : ""}
                      {b.intended_use ? ` · ${b.intended_use}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {b.status === "Completed" && !b.has_review && (
                      <Button
                        variant="soft"
                        size="xs"
                        aria-expanded={reviewBookingId === b.id}
                        aria-controls={`review-form-${b.id}`}
                        onClick={() => onOpenReview(b.id)}
                        className="px-3 py-1.5"
                      >
                        Rate & Review
                      </Button>
                    )}
                    {Boolean(b.has_review) && (
                      <span className="text-xs text-slate-600">Reviewed</span>
                    )}
                    {b.status === "Completed" && onOpenDispute && (
                      <button
                        type="button"
                        onClick={() => onOpenDispute(b.id)}
                        className="text-[11px] font-medium text-amber-800 hover:underline cursor-pointer"
                      >
                        Dispute
                      </button>
                    )}
                  </div>
                </div>

                {reviewBookingId === b.id && (
                  <form
                    id={`review-form-${b.id}`}
                    onSubmit={(e) => void onSubmitReview(e)}
                    className="p-3 bg-[#F8FAF5] border border-slate-200 rounded-lg space-y-2"
                  >
                    <div className="flex items-center gap-3">
                      <label
                        htmlFor={`review-rating-${b.id}`}
                        className="text-xs font-medium text-slate-700"
                      >
                        Rating:
                      </label>
                      <select
                        id={`review-rating-${b.id}`}
                        value={reviewRating}
                        onChange={(e) => onReviewRatingChange(Number(e.target.value))}
                        className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                      >
                        {[5, 4, 3, 2, 1].map((r) => (
                          <option key={r} value={r}>
                            {r} Stars
                          </option>
                        ))}
                      </select>
                    </div>
                    <label htmlFor={`review-comment-${b.id}`} className="sr-only">
                      Review Comment
                    </label>
                    <input
                      id={`review-comment-${b.id}`}
                      type="text"
                      required
                      value={reviewComment}
                      onChange={(e) => onReviewCommentChange(e.target.value)}
                      placeholder="Share machine performance & operator punctuality..."
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <div className="flex gap-2">
                      <Button type="submit" size="xs" className="px-3 rounded">
                        Submit Review
                      </Button>
                      <Button variant="ghost" size="xs" onClick={() => onOpenReview(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
