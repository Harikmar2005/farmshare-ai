import { useEffect, useState } from "react";
import { Mic, Phone, Sparkles } from "lucide-react";
import { apiFetch } from "../../lib/api.ts";
import type { BookingRecord, EquipmentItem, FarmerProfile, UserAccount } from "../../types.ts";
import type { AppSection } from "../Navbar.tsx";

export const TAMIL_NADU_DISTRICTS = [
  "Thanjavur",
  "Trichy",
  "Madurai",
  "Coimbatore",
  "Salem",
  "Erode",
  "Chennai",
];

/** Props for the farmer bookings, reviews, and farm profile workspace. */
export interface FarmerDashboardProps {
  /** Authenticated farmer user account and farm profile. */
  user: UserAccount;
  /** Opens the equipment detail and booking modal. */
  onSelectEquipment: (id: number) => void;
  /** Navigates to Marketplace, AI Matcher, or Voice AI sections. */
  onNavigate: (section: AppSection) => void;
  /** Counter incremented when bookings change externally. */
  refreshSignal: number;
  /** Propagates updated farmer profile state to the parent App. */
  onUserUpdated: (u: UserAccount) => void;
}

export function FarmerDashboard({
  user,
  onSelectEquipment,
  onNavigate,
  refreshSignal,
  onUserUpdated,
}: FarmerDashboardProps) {
  const profile = user.profile as FarmerProfile | null;
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [nearby, setNearby] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile editing
  const [editingProfile, setEditingProfile] = useState(false);
  const [district, setDistrict] = useState(profile?.district || "Thanjavur");
  const [town, setTown] = useState(profile?.town || "Orathanadu");
  const [acres, setAcres] = useState(String(profile?.farm_size_acres || 2.5));
  const [crops, setCrops] = useState(profile?.primary_crops || "Paddy");
  const [profileMsg, setProfileMsg] = useState("");

  // Review state
  const [reviewBookingId, setReviewBookingId] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [actionError, setActionError] = useState("");

  const [reloadTick, setReloadTick] = useState(0);
  const farmerDistrict = profile?.district || "Thanjavur";

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ bookings: BookingRecord[] }>("/api/bookings"),
      apiFetch<{ equipment: EquipmentItem[] }>(
        `/api/equipment?nearDistrict=${encodeURIComponent(farmerDistrict)}&sort=distance`
      ),
    ])
      .then(([bRes, eRes]) => {
        if (!active) return;
        setBookings(bRes.bookings);
        setNearby(eRes.equipment.slice(0, 4));
      })
      .catch((err) => {
        if (active) {
          setActionError(err instanceof Error ? err.message : "Failed to load farmer data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [farmerDistrict, refreshSignal, reloadTick]);

  const reloadFarmerData = () => setReloadTick((t) => t + 1);

  const handleCancelBooking = async (id: number) => {
    setActionError("");
    try {
      await apiFetch(`/api/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Cancelled" }),
      });
      void reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel booking.");
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    setActionError("");
    try {
      await apiFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          booking_id: reviewBookingId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setReviewBookingId(null);
      setReviewComment("");
      void reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not submit review.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError("");
    try {
      const res = await apiFetch<{ user: UserAccount }>("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({
          district,
          town,
          village: town,
          farm_size_acres: Number(acres),
          primary_crops: crops,
        }),
      });
      onUserUpdated(res.user);
      setEditingProfile(false);
      setProfileMsg("Farm profile updated.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update profile.");
    }
  };

  const upcoming = bookings.filter((b) => b.status === "Pending" || b.status === "Accepted");
  const history = bookings.filter((b) => b.status !== "Pending" && b.status !== "Accepted");

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
        >
          {actionError}
        </div>
      )}
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Farmer Workspace {user.is_demo ? "· Demo Profile" : ""}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">Vanakkam, {user.full_name}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {profile?.village}, {profile?.district} ·{" "}
            <span className="font-mono tabular-nums">{profile?.farm_size_acres} acres</span> ·
            Crops: {profile?.primary_crops}
          </p>
          {profileMsg && (
            <p role="status" className="text-xs text-[#15803D] mt-1">
              {profileMsg}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate("voice-ai")}
            className="px-4 py-2 bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            Tamil Voice AI
          </button>
          <button
            type="button"
            onClick={() => onNavigate("ai-matcher")}
            className="px-4 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            AI Equipment Match
          </button>
          <button
            type="button"
            aria-expanded={editingProfile}
            aria-controls="farmer-profile-form"
            onClick={() => setEditingProfile((p) => !p)}
            className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            {editingProfile ? "Close Profile" : "Edit Farm Details"}
          </button>
        </div>
      </div>

      {editingProfile && (
        <form
          id="farmer-profile-form"
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label
              htmlFor="farmer-prof-district"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              District
            </label>
            <select
              id="farmer-prof-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="farmer-prof-town"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Village / Town
            </label>
            <input
              id="farmer-prof-town"
              type="text"
              value={town}
              onChange={(e) => setTown(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label
              htmlFor="farmer-prof-acres"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Acres
            </label>
            <input
              id="farmer-prof-acres"
              type="number"
              step="0.5"
              value={acres}
              onChange={(e) => setAcres(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="farmer-prof-crops"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Primary Crops
            </label>
            <input
              id="farmer-prof-crops"
              type="text"
              value={crops}
              onChange={(e) => setCrops(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="py-2 px-4 bg-[#15803D] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Save Profile
          </button>
        </form>
      )}

      {/* Nearby Recommended Equipment */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Nearby Equipment Around {profile?.district || "Thanjavur"}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("marketplace")}
            className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
          >
            View All Marketplace
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {nearby.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs text-slate-600 font-mono tabular-nums">
                  {item.category_name} · {item.distance_km} km
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{item.name}</h3>
                <div className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                  ₹{item.price_per_hour}/hr · ₹{item.price_per_day}/day
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectEquipment(item.id)}
                className="w-full py-2 px-3 bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] text-xs font-semibold rounded-lg cursor-pointer"
              >
                Book Equipment
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Bookings & History */}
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
              <button
                type="button"
                onClick={() => onNavigate("marketplace")}
                className="px-3.5 py-2 bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] text-xs font-semibold rounded-lg cursor-pointer"
              >
                Browse Equipment Marketplace
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcoming.map((b) => {
                const isAccepted = b.status === "Accepted";
                const dialHref = b.owner_phone ? `tel:${b.owner_phone.replace(/[^\d+]/g, "")}` : "";
                return (
                  <div key={b.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {b.equipment_name}
                      </div>
                      <div className="text-xs text-slate-600 font-mono tabular-nums">
                        {b.booking_date} · {b.duration_value} {b.duration_type} · ₹
                        {b.total_price.toLocaleString("en-IN")} · {b.status}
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
                    <button
                      type="button"
                      onClick={() => void handleCancelBooking(b.id)}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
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
              <button
                type="button"
                onClick={() => onNavigate("activity-guide")}
                className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Plan Crop Activity Stages
              </button>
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
                        {b.booking_date} · ₹{b.total_price.toLocaleString("en-IN")} · {b.status}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {b.fulfillment || "Pickup"}
                        {b.fulfillment === "Delivery" && b.delivery_village
                          ? ` (${b.delivery_village})`
                          : ""}
                        {b.intended_use ? ` · ${b.intended_use}` : ""}
                      </div>
                    </div>
                    {b.status === "Completed" && !b.has_review && (
                      <button
                        type="button"
                        aria-expanded={reviewBookingId === b.id}
                        aria-controls={`review-form-${b.id}`}
                        onClick={() => setReviewBookingId(b.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] rounded-md cursor-pointer shrink-0"
                      >
                        Rate & Review
                      </button>
                    )}
                    {Boolean(b.has_review) && (
                      <span className="text-xs text-slate-600 shrink-0">Reviewed</span>
                    )}
                  </div>

                  {reviewBookingId === b.id && (
                    <form
                      id={`review-form-${b.id}`}
                      onSubmit={(e) => void handleSubmitReview(e)}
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
                          onChange={(e) => setReviewRating(Number(e.target.value))}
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
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Share machine performance & operator punctuality..."
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded bg-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="px-3 py-1 bg-[#15803D] text-white text-xs font-semibold rounded cursor-pointer"
                        >
                          Submit Review
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewBookingId(null)}
                          className="px-3 py-1 text-xs text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
