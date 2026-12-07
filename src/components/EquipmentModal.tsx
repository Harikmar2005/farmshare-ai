import { useEffect, useRef, useState } from "react";
import {
  X,
  Calendar,
  MapPin,
  Star,
  ShieldCheck,
  Flag,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { ApiError, apiFetch } from "../lib/api.ts";
import { useFocusTrap } from "../lib/useFocusTrap.ts";
import type { EquipmentAlternative, EquipmentItem, UserAccount } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";

/** Props for the equipment inspection, calendar, and simulated booking modal. */
export interface EquipmentModalProps {
  /** Equipment ID currently open in the modal, or null when closed. */
  equipmentId: number | null;
  /** Currently authenticated user account or null if guest. */
  user: UserAccount | null;
  /** When true, hides heavy equipment photography inside the modal. */
  lowBandwidth?: boolean;
  /** Callback invoked to close the modal. */
  onClose: () => void;
  /** Callback to open the authentication modal when guest tries to book. */
  onOpenAuth: () => void;
  /** Callback invoked to switch the modal to a nearby alternative listing. */
  onSelectEquipment?: (id: number) => void;
  /** Callback invoked after a booking is created to refresh dashboards. */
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
  lowBandwidth = false,
  onClose,
  onOpenAuth,
  onSelectEquipment,
  onBookingCreated,
}: EquipmentModalProps) {
  const [detail, setDetail] = useState<EquipmentDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const [windowStartMs] = useState(() => Date.now());
  const [bookingDate, setBookingDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [durationType, setDurationType] = useState<"hours" | "days">("hours");
  const [durationValue, setDurationValue] = useState(4);
  const [fulfillment, setFulfillment] = useState<"Pickup" | "Delivery">("Pickup");
  const [deliveryVillage, setDeliveryVillage] = useState("");
  const [intendedUse, setIntendedUse] = useState<string>("Land preparation");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState("");
  const [alternatives, setAlternatives] = useState<EquipmentAlternative[]>([]);
  const [conflictTriggered, setConflictTriggered] = useState(false);

  // Report state
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("Pricing or specification discrepancy");
  const [reportDetails, setReportDetails] = useState("");
  const [reportMsg, setReportMsg] = useState("");
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(Boolean(equipmentId), dialogRef, onClose);

  useEffect(() => {
    if (!equipmentId) return;
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<EquipmentDetailResponse>(`/api/equipment/${equipmentId}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!cancelled) {
          setDetail(data);
          setBookingError("");
          setBookingSuccess("");
          setAlternatives([]);
          setConflictTriggered(false);
          setShowReport(false);
          setReportMsg("");
        }
      })
      .catch((err) => {
        if (!cancelled && (err as { name?: string })?.name !== "AbortError") {
          setDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [equipmentId]);

  const activeDetail = detail?.equipment.id === equipmentId ? detail : null;
  const eq = activeDetail?.equipment;
  const unavailableDates = new Set([
    ...(activeDetail?.blocked_dates.map((b) => b.blocked_date) || []),
    ...(activeDetail?.booked_dates.map((b) => b.booking_date) || []),
  ]);
  const isSelectedDateUnavailable = unavailableDates.has(bookingDate);

  const hasFreeDateInWindow = (() => {
    if (!eq) return true;
    if (!eq.is_available) return false;
    for (let i = 0; i < 30; i += 1) {
      const candidate = new Date(windowStartMs + i * 86400000).toISOString().slice(0, 10);
      if (!unavailableDates.has(candidate)) return true;
    }
    return false;
  })();

  const shouldShowAlternatives = Boolean(
    eq &&
    (isSelectedDateUnavailable || !eq.is_available || !hasFreeDateInWindow || conflictTriggered)
  );

  const [alternativesKey, setAlternativesKey] = useState<string | null>(null);
  const targetAltKey =
    eq && (isSelectedDateUnavailable || !eq.is_available || !hasFreeDateInWindow)
      ? `${eq.id}:${bookingDate}`
      : null;
  const loadingAlternatives = Boolean(targetAltKey && alternativesKey !== targetAltKey);

  useEffect(() => {
    if (!eq || !targetAltKey) {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<{ alternatives: EquipmentAlternative[] }>(
      `/api/equipment/${eq.id}/alternatives?date=${encodeURIComponent(bookingDate)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!cancelled) {
          setAlternatives(res.alternatives || []);
          setAlternativesKey(targetAltKey);
        }
      })
      .catch((err) => {
        if (!cancelled && (err as { name?: string })?.name !== "AbortError") {
          setAlternatives([]);
          setAlternativesKey(targetAltKey);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [eq, bookingDate, targetAltKey]);

  if (!equipmentId) return null;

  const estimatedPrice = eq
    ? durationType === "hours"
      ? eq.price_per_hour * durationValue
      : eq.price_per_day * durationValue
    : 0;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role !== "farmer" && user.role !== "admin") {
      setBookingError("Switch to a Farmer account to submit equipment booking requests.");
      return;
    }
    if (fulfillment === "Delivery" && deliveryVillage.trim().length < 2) {
      setBookingError("Delivery village is required when Delivery is selected.");
      return;
    }
    setSubmitting(true);
    setBookingError("");
    setBookingSuccess("");
    try {
      const res = await apiFetch<{ id: number; total_price: number }>("/api/bookings", {
        method: "POST",
        dedupeKey: `book:${eq!.id}:${bookingDate}:${durationType}:${durationValue}:${fulfillment}`,
        body: JSON.stringify({
          equipment_id: eq!.id,
          booking_date: bookingDate,
          duration_type: durationType,
          duration_value: durationValue,
          fulfillment,
          ...(fulfillment === "Delivery" ? { delivery_village: deliveryVillage.trim() } : {}),
          intended_use: intendedUse,
          notes,
        }),
      });
      setBookingSuccess(
        `Simulated booking #${res.id} sent for ₹${res.total_price.toLocaleString("en-IN")}. Owner will review shortly.`
      );
      setConflictTriggered(false);
      setAlternatives([]);
      onBookingCreated();
      const refreshed = await apiFetch<EquipmentDetailResponse>(`/api/equipment/${eq!.id}`);
      setDetail(refreshed);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictTriggered(true);
        const payload = err.data as { alternatives?: EquipmentAlternative[] } | undefined;
        if (Array.isArray(payload?.alternatives)) {
          setAlternatives(payload.alternatives);
        }
      }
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
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-modal-title"
        tabIndex={-1}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-lg focus:outline-none"
      >
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs text-slate-600">
              {eq
                ? `${eq.category_name} · ${eq.district} ${eq.is_demo ? "· Demo Listing" : ""}`
                : "Loading equipment"}
            </p>
            <h2
              id="equipment-modal-title"
              className="text-lg font-semibold text-slate-900 truncate"
            >
              {eq?.name || "Equipment Details"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details modal"
            className="p-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {loading || !eq ? (
          <div className="p-8 text-center text-sm text-slate-600">Loading equipment details...</div>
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
                  lowBandwidth={lowBandwidth}
                  className={lowBandwidth ? "w-full h-40" : "w-full h-64"}
                />
              </div>

              <div>
                <p lang="ta" className="text-sm font-medium text-[#15803D]">
                  {eq.tamil_name}
                </p>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed">{eq.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 py-3 border-y border-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  {eq.village}, {eq.town}, {eq.district}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span className="tabular-nums font-medium">{eq.rating_avg.toFixed(1)}</span> (
                  {eq.total_reviews} reviews)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  {eq.business_name} ({eq.verification_status})
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Technical Specifications
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(eq.specifications || {}).map(([key, val]) => (
                    <div
                      key={key}
                      className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200"
                    >
                      <div className="text-xs text-slate-600">{key}</div>
                      <div className="text-xs font-semibold text-slate-900 mt-0.5">{val}</div>
                    </div>
                  ))}
                  <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600">Condition</div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">
                      {eq.condition}
                    </div>
                  </div>
                  <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
                    <div className="text-xs text-slate-600">Suitable Crops</div>
                    <div className="text-xs font-semibold text-slate-900 mt-0.5">
                      {eq.suitable_crops.join(", ")}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Farmer Reviews ({activeDetail?.reviews.length || 0})
                </h3>
                {detail?.reviews.length === 0 ? (
                  <p className="text-xs text-slate-600">No farmer reviews submitted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail?.reviews.map((rev) => (
                      <div key={rev.id} className="p-3 rounded-lg border border-slate-200 bg-white">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{rev.farmer_name}</span>
                          <span className="font-mono tabular-nums text-amber-700">
                            {rev.rating}/5 Stars
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 mt-1">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  aria-expanded={showReport}
                  aria-controls="equipment-report-form"
                  onClick={() => setShowReport((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-red-700 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  Report an issue with this listing
                </button>
                {reportMsg && (
                  <p role="status" className="text-xs text-[#15803D] mt-1">
                    {reportMsg}
                  </p>
                )}
                {showReport && (
                  <form
                    id="equipment-report-form"
                    onSubmit={(e) => void handleReportSubmit(e)}
                    className="mt-3 p-3 border border-slate-200 rounded-lg space-y-2"
                  >
                    <label
                      htmlFor="report-reason"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Issue Reason
                    </label>
                    <input
                      id="report-reason"
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      required
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <label
                      htmlFor="report-details"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Details
                    </label>
                    <textarea
                      id="report-details"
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
                    <div className="text-xs text-slate-600">Hourly Rate</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      ₹{eq.price_per_hour}
                      <span className="text-xs font-normal text-slate-600">/hr</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-600">Full Day Rate</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#15803D]">
                      ₹{eq.price_per_day}
                      <span className="text-xs font-normal text-slate-600">/day</span>
                    </div>
                  </div>
                </div>

                {unavailableDates.size > 0 && (
                  <div className="p-3 rounded-lg bg-white border border-slate-200">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                      <span>Booked or Blocked Dates</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-slate-700">
                      {Array.from(unavailableDates).sort().join(" · ")}
                    </p>
                  </div>
                )}

                <form onSubmit={(e) => void handleBook(e)} className="space-y-3">
                  <div>
                    <label
                      htmlFor="booking-date"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Select Required Date <span lang="ta">/ தேவைப்படும் தேதி</span>
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={bookingDate}
                      aria-invalid={isSelectedDateUnavailable || Boolean(bookingError)}
                      aria-describedby={
                        isSelectedDateUnavailable
                          ? "booking-date-error"
                          : bookingError
                            ? "equipment-booking-error"
                            : undefined
                      }
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                    {isSelectedDateUnavailable && (
                      <p id="booking-date-error" role="alert" className="text-xs text-red-700 mt-1">
                        This date already has an active reservation or maintenance block.
                      </p>
                    )}
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-1">
                      Rental Unit <span lang="ta">/ வாடகை அலகு</span>
                    </span>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Rental unit">
                      <button
                        type="button"
                        aria-pressed={durationType === "hours"}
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
                        aria-pressed={durationType === "days"}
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
                    <label
                      htmlFor="booking-duration"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Duration ({durationType}) <span lang="ta">/ கால அளவு</span>
                    </label>
                    <input
                      id="booking-duration"
                      type="number"
                      min={1}
                      max={durationType === "hours" ? 12 : 14}
                      value={durationValue}
                      onChange={(e) => setDurationValue(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>

                  <fieldset className="space-y-1.5">
                    <legend className="block text-xs font-medium text-slate-700">
                      Fulfillment <span lang="ta">/ பெறுதல் முறை</span>
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <label
                        htmlFor="booking-fulfillment-pickup"
                        className={`flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                          fulfillment === "Pickup"
                            ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        <input
                          id="booking-fulfillment-pickup"
                          type="radio"
                          name="booking-fulfillment"
                          value="Pickup"
                          checked={fulfillment === "Pickup"}
                          onChange={() => {
                            setFulfillment("Pickup");
                            setDeliveryVillage("");
                          }}
                          className="accent-[#15803D]"
                        />
                        <span>
                          Pickup <span lang="ta">/ நேரில்</span>
                        </span>
                      </label>
                      <label
                        htmlFor="booking-fulfillment-delivery"
                        className={`flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                          fulfillment === "Delivery"
                            ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        <input
                          id="booking-fulfillment-delivery"
                          type="radio"
                          name="booking-fulfillment"
                          value="Delivery"
                          checked={fulfillment === "Delivery"}
                          onChange={() => setFulfillment("Delivery")}
                          className="accent-[#15803D]"
                        />
                        <span>
                          Delivery <span lang="ta">/ டெலிவரி</span>
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  {fulfillment === "Delivery" && (
                    <div>
                      <label
                        htmlFor="booking-delivery-village"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Delivery Village <span lang="ta">/ டெலிவரி கிராமம்</span>
                      </label>
                      <input
                        id="booking-delivery-village"
                        type="text"
                        required
                        value={deliveryVillage}
                        onChange={(e) => setDeliveryVillage(e.target.value)}
                        placeholder="e.g., Orathanadu"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="booking-intended-use"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Intended Use <span lang="ta">/ பயன்பாட்டு நோக்கம்</span>
                    </label>
                    <select
                      id="booking-intended-use"
                      value={intendedUse}
                      onChange={(e) => setIntendedUse(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Land preparation">Land preparation / நிலம் தயாரிப்பு</option>
                      <option value="Sowing">Sowing / விதைப்பு</option>
                      <option value="Irrigation">Irrigation / நீர்ப்பாசனம்</option>
                      <option value="Spraying">Spraying / மருந்து தெளிப்பு</option>
                      <option value="Harvesting">Harvesting / அறுவடை</option>
                      <option value="Transport">Transport / போக்குவரத்து</option>
                      <option value="Other">Other / பிற</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="booking-notes"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Field Location & Crop Notes <span lang="ta">/ நிலம் & பயிர் குறிப்புகள்</span>
                    </label>
                    <textarea
                      id="booking-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g., 2.5 acres wet paddy block near main canal"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">Estimated Total</span>
                    <span className="text-lg font-bold font-mono tabular-nums text-[#14532D]">
                      ₹{estimatedPrice.toLocaleString("en-IN")}
                    </span>
                  </div>

                  {bookingError && (
                    <div
                      id="equipment-booking-error"
                      role="alert"
                      className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{bookingError}</span>
                    </div>
                  )}

                  {bookingSuccess && (
                    <div
                      role="status"
                      className="p-3 rounded-lg bg-[#DCFCE7] border border-emerald-300 flex items-start gap-2 text-xs text-[#14532D]"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{bookingSuccess}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !eq.is_available || isSelectedDateUnavailable}
                    className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] disabled:bg-slate-200 disabled:text-slate-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? "Sending Request..."
                      : user
                        ? "Send Booking Request"
                        : "Sign In to Book Equipment"}
                  </button>

                  <p className="text-[11px] text-slate-600 text-center">
                    Simulated Demo Booking — No real payment is processed online.
                  </p>
                </form>

                {shouldShowAlternatives && (
                  <section
                    aria-live="polite"
                    aria-labelledby="nearby-alternatives-heading"
                    className="p-3.5 rounded-lg bg-white border border-amber-300 space-y-2.5"
                  >
                    <div>
                      <h3
                        id="nearby-alternatives-heading"
                        className="text-xs font-semibold text-slate-900"
                      >
                        Similar equipment nearby{" "}
                        <span lang="ta" className="text-[#15803D]">
                          / அருகிலுள்ள ஒத்த இயந்திரங்கள்
                        </span>
                      </h3>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Available on {bookingDate}{" "}
                        <span lang="ta">/ {bookingDate} அன்று கிடைக்கும்</span>
                      </p>
                    </div>

                    {loadingAlternatives ? (
                      <p className="text-xs text-slate-600">
                        Checking nearby alternatives... <span lang="ta">/ தேடுகிறது...</span>
                      </p>
                    ) : alternatives.length === 0 ? (
                      <p className="text-xs text-slate-600">
                        No nearby same-category alternatives are free on {bookingDate}.{" "}
                        <span lang="ta">வேறு தேதியைத் தேர்ந்தெடுக்கவும்.</span>
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {alternatives.map((alt) => (
                          <li key={alt.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectEquipment) {
                                  onSelectEquipment(alt.id);
                                } else {
                                  setBookingDate(alt.next_available_date);
                                }
                              }}
                              className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] focus-visible:outline-2 focus-visible:outline-[#14532D] transition-colors cursor-pointer space-y-1"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 truncate">
                                    {alt.name}
                                  </div>
                                  <div lang="ta" className="text-[11px] text-[#15803D] truncate">
                                    {alt.tamil_name}
                                  </div>
                                </div>
                                <span className="text-xs font-mono tabular-nums font-semibold text-[#14532D] shrink-0">
                                  ₹{alt.price_per_hour}/hr
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                                {alt.distance_km} km · {alt.condition} · ₹{alt.price_per_day}/day
                              </div>
                              <div className="text-[11px] text-slate-700">
                                Next free <span lang="ta">/ அடுத்த கிடைக்கும் தேதி</span>:{" "}
                                <span className="font-mono tabular-nums font-medium">
                                  {alt.next_available_date}
                                </span>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
