import { useEffect, useState } from "react";
import { X, Calendar, MapPin, Star, ShieldCheck, Flag, AlertCircle, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type { EquipmentItem, UserAccount } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";

interface EquipmentModalProps {
  equipmentId: number | null;
  user: UserAccount | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onBookingCreated: () => void;
}

interface EquipmentDetailResponse {
  equipment: EquipmentItem;
  blocked_dates: Array<{ blocked_date: string; reason: string }>;
  booked_dates: Array<{ booking_date: string; status: string }>;
  reviews: Array<{
    id: number;
    farmer_name: string;
    rating: number;
    comment: string;
    created_at: string;
  }>;
}

export function EquipmentModal({
  equipmentId,
  user,
  onClose,
  onOpenAuth,
  onBookingCreated,
}: EquipmentModalProps) {
  const [detail, setDetail] = useState<EquipmentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [bookingDate, setBookingDate] = useState(tomorrow);
  const [durationType, setDurationType] = useState<"hours" | "days">("hours");
  const [durationValue, setDurationValue] = useState(4);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState("");

  // Report state
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("Pricing or specification discrepancy");
  const [reportDetails, setReportDetails] = useState("");
  const [reportMsg, setReportMsg] = useState("");

  useEffect(() => {
    if (!equipmentId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    setBookingError("");
    setBookingSuccess("");
    setShowReport(false);
    setReportMsg("");
    apiFetch<EquipmentDetailResponse>(`/api/equipment/${equipmentId}`)
      .then((data) => setDetail(data))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [equipmentId]);

  if (!equipmentId) return null;

  const eq = detail?.equipment;
  const unavailableDates = new Set([
    ...(detail?.blocked_dates.map((b) => b.blocked_date) || []),
    ...(detail?.booked_dates.map((b) => b.booking_date) || []),
  ]);
  const isSelectedDateUnavailable = unavailableDates.has(bookingDate);

  const estimatedPrice = eq
    ? durationType === "hours"
      ? eq.price_per_hour * durationValue
      : eq.price_per_day * durationValue
    : 0;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role !== "farmer" && user.role !== "admin") {
      setBookingError("Switch to a Farmer account to submit equipment booking requests.");
      return;
    }
    setSubmitting(true);
    setBookingError("");
    setBookingSuccess("");
    try {
      const res = await apiFetch<{ id: number; total_price: number }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          equipment_id: eq!.id,
          booking_date: bookingDate,
          duration_type: durationType,
          duration_value: durationValue,
          notes,
        }),
      });
      setBookingSuccess(
        `Simulated booking #${res.id} sent for ₹${res.total_price.toLocaleString("en-IN")}. Owner will review shortly.`
      );
      onBookingCreated();
      // Refresh availability dates
      const refreshed = await apiFetch<EquipmentDetailResponse>(`/api/equipment/${eq!.id}`);
      setDetail(refreshed);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : "Could not place booking");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          equipment_id: eq!.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportMsg("Report submitted to platform administrators.");
      setReportDetails("");
      setShowReport(false);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : "Could not submit report");
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-lg">
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">
              {eq ? `${eq.category_name} · ${eq.district} ${eq.is_demo ? "· Demo Listing" : ""}` : "Loading equipment"}
            </p>
            <h2 className="text-lg font-semibold text-slate-900 truncate">
              {eq?.name || "Equipment Details"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !eq ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading equipment details...</div>
        ) : (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Details Column */}
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-xl overflow-hidden border border-slate-200">
                <EquipmentVisual
                  imageUrl={eq.image_url}
                  imageKind={eq.image_kind}
                  name={eq.name}
                  categorySlug={eq.category_slug}
                  className="w-full h-64"
                />
              </div>

              <div>
                <p className="text-sm font-medium text-[#15803D]">{eq.tamil_name}</p>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">{eq.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 py-3 border-y border-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#15803D]" />
                  {eq.village}, {eq.town}, {eq.district}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  <span className="tabular-nums font-medium">{eq.rating_avg.toFixed(1)}</span> ({eq.total_reviews} reviews)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
                  {eq.business_name} ({eq.verification_status})
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Technical Specifications
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(eq.specifications || {}).map(([key, val]) => (
                    <div key={key} className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
                      <div className="text-xs text-slate-500">{key}</div>
                      <div className="text-xs font-semibold text-slate-900 mt-0.5">{val}</div>
                    </div>
                  ))}
                  <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-500">Condition</div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">{eq.condition}</div>
                  </div>
                  <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-500">Suitable Crops</div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">
                      {eq.suitable_crops.join(", ")}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Farmer Reviews ({detail?.reviews.length || 0})
                </h3>
                {detail?.reviews.length === 0 ? (
                  <p className="text-xs text-slate-500">No farmer reviews submitted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail?.reviews.map((rev) => (
                      <div key={rev.id} className="p-3 rounded-lg border border-slate-200 bg-white">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{rev.farmer_name}</span>
                          <span className="font-mono tabular-nums text-amber-600">
                            {rev.rating}/5 Stars
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowReport((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Report an issue with this listing
                </button>
                {reportMsg && <p className="text-xs text-[#15803D] mt-1">{reportMsg}</p>}
                {showReport && (
                  <form onSubmit={handleReportSubmit} className="mt-3 p-3 border border-slate-200 rounded-lg space-y-2">
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      required
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <textarea
                      rows={2}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Describe the discrepancy..."
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-md cursor-pointer"
                    >
                      Submit Report
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Right Contiguous Booking Module */}
            <div className="lg:col-span-5">
              <div className="sticky top-20 p-5 rounded-xl border border-slate-200 bg-[#F8FAF5] space-y-4">
                <div className="flex items-baseline justify-between pb-3 border-b border-slate-200">
                  <div>
                    <div className="text-xs text-slate-500">Hourly Rate</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      ₹{eq.price_per_hour}
                      <span className="text-xs font-normal text-slate-500">/hr</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Full Day Rate</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#15803D]">
                      ₹{eq.price_per_day}
                      <span className="text-xs font-normal text-slate-500">/day</span>
                    </div>
                  </div>
                </div>

                {unavailableDates.size > 0 && (
                  <div className="p-3 rounded-lg bg-white border border-slate-200">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-600" />
                      <span>Booked or Blocked Dates</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-slate-600">
                      {Array.from(unavailableDates).sort().join(" · ")}
                    </p>
                  </div>
                )}

                <form onSubmit={handleBook} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Select Required Date
                    </label>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                    {isSelectedDateUnavailable && (
                      <p className="text-xs text-red-600 mt-1">
                        This date already has an active reservation or maintenance block.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Rental Unit
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDurationType("hours");
                          setDurationValue(4);
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                          durationType === "hours"
                            ? "bg-[#15803D] text-white border-[#15803D]"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        Hourly
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDurationType("days");
                          setDurationValue(1);
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                          durationType === "days"
                            ? "bg-[#15803D] text-white border-[#15803D]"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        Daily
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Duration ({durationType})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={durationType === "hours" ? 12 : 14}
                      value={durationValue}
                      onChange={(e) => setDurationValue(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Field Location & Crop Notes
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g., 2.5 acres wet paddy block near main canal"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">Estimated Total</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#14532D]">
                      ₹{estimatedPrice.toLocaleString("en-IN")}
                    </span>
                  </div>

                  {bookingError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bookingError}</span>
                    </div>
                  )}

                  {bookingSuccess && (
                    <div className="p-3 rounded-lg bg-[#DCFCE7] border border-emerald-300 flex items-start gap-2 text-xs text-[#14532D]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bookingSuccess}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !eq.is_available || isSelectedDateUnavailable}
                    className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] disabled:bg-slate-300 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? "Sending Request..."
                      : user
                      ? "Send Booking Request"
                      : "Sign In to Book Equipment"}
                  </button>

                  <p className="text-[11px] text-slate-500 text-center">
                    Simulated Demo Booking — No real payment is processed online.
                  </p>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
