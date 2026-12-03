import { useCallback, useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Plus, Trash2, Upload, Check, X as XIcon, Calendar, Mic, Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type {
  BookingRecord,
  EquipmentCategory,
  EquipmentItem,
  FarmerProfile,
  UserAccount,
} from "../types.ts";
import type { AppSection } from "./Navbar.tsx";

interface RoleDashboardViewProps {
  user: UserAccount | null;
  onOpenAuth: () => void;
  onSelectEquipment: (id: number) => void;
  onNavigate: (section: AppSection) => void;
  refreshSignal: number;
  onUserUpdated: (user: UserAccount) => void;
}

const DISTRICTS = ["Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];

export function RoleDashboardView({
  user,
  onOpenAuth,
  onSelectEquipment,
  onNavigate,
  refreshSignal,
  onUserUpdated,
}: RoleDashboardViewProps) {
  if (!user) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900">
            Role-Based Dashboards for Farmers, Owners & Admins
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Sign in with your account or pick one of our 16 preloaded Tamil Nadu demonstration profiles to manage bookings, equipment fleets, or platform verifications.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-6 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Sign In or Choose Demo Profile
          </button>
        </div>
      </section>
    );
  }

  if (user.role === "farmer") {
    return (
      <FarmerDashboard
        user={user}
        onSelectEquipment={onSelectEquipment}
        onNavigate={onNavigate}
        refreshSignal={refreshSignal}
        onUserUpdated={onUserUpdated}
      />
    );
  }

  if (user.role === "owner") {
    return <OwnerDashboard user={user} refreshSignal={refreshSignal} />;
  }

  return <AdminDashboard user={user} refreshSignal={refreshSignal} />;
}

function FarmerDashboard({
  user,
  onSelectEquipment,
  onNavigate,
  refreshSignal,
  onUserUpdated,
}: {
  user: UserAccount;
  onSelectEquipment: (id: number) => void;
  onNavigate: (section: AppSection) => void;
  refreshSignal: number;
  onUserUpdated: (u: UserAccount) => void;
}) {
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

  const loadFarmerData = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, eRes] = await Promise.all([
        apiFetch<{ bookings: BookingRecord[] }>("/api/bookings"),
        apiFetch<{ equipment: EquipmentItem[] }>(
          `/api/equipment?nearDistrict=${encodeURIComponent(profile?.district || "Thanjavur")}&sort=distance`
        ),
      ]);
      setBookings(bRes.bookings);
      setNearby(eRes.equipment.slice(0, 4));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to load farmer data.");
    } finally {
      setLoading(false);
    }
  }, [profile?.district]);

  useEffect(() => {
    void loadFarmerData();
  }, [loadFarmerData, refreshSignal]);

  const handleCancelBooking = async (id: number) => {
    setActionError("");
    try {
      await apiFetch(`/api/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Cancelled" }),
      });
      void loadFarmerData();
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
      void loadFarmerData();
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
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {actionError}
        </div>
      )}
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Farmer Workspace {user.is_demo ? "· Demo Profile" : ""}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Vanakkam, {user.full_name}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {profile?.village}, {profile?.district} ·{" "}
            <span className="font-mono tabular-nums">{profile?.farm_size_acres} acres</span> · Crops:{" "}
            {profile?.primary_crops}
          </p>
          {profileMsg && <p className="text-xs text-[#15803D] mt-1">{profileMsg}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate("voice-ai")}
            className="px-4 py-2 bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            Tamil Voice AI
          </button>
          <button
            type="button"
            onClick={() => onNavigate("ai-matcher")}
            className="px-4 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            AI Equipment Match
          </button>
          <button
            type="button"
            onClick={() => setEditingProfile((p) => !p)}
            className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            {editingProfile ? "Close Profile" : "Edit Farm Details"}
          </button>
        </div>
      </div>

      {editingProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label htmlFor="farmer-prof-district" className="block text-xs font-medium text-slate-700 mb-1">
              District
            </label>
            <select
              id="farmer-prof-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="farmer-prof-town" className="block text-xs font-medium text-slate-700 mb-1">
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
            <label htmlFor="farmer-prof-acres" className="block text-xs font-medium text-slate-700 mb-1">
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
            <label htmlFor="farmer-prof-crops" className="block text-xs font-medium text-slate-700 mb-1">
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
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  {item.category_name} · {item.distance_km} km
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{item.name}</h3>
                <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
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
            <p className="text-xs text-slate-500">Loading...</p>
          ) : upcoming.length === 0 ? (
            <p className="text-xs text-slate-500">
              No upcoming bookings. Browse the marketplace to schedule equipment.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcoming.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {b.equipment_name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {b.booking_date} · {b.duration_value} {b.duration_type} · ₹
                      {b.total_price.toLocaleString("en-IN")} · {b.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCancelBooking(b.id)}
                    className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Booking History & Reviews ({history.length})
          </h2>
          {history.length === 0 ? (
            <p className="text-xs text-slate-500">No past bookings recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((b) => (
                <div key={b.id} className="py-3 space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {b.equipment_name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {b.booking_date} · ₹{b.total_price.toLocaleString("en-IN")} · {b.status}
                      </div>
                    </div>
                    {b.status === "Completed" && !b.has_review && (
                      <button
                        type="button"
                        onClick={() => setReviewBookingId(b.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#14532D] bg-[#DCFCE7] rounded-md cursor-pointer shrink-0"
                      >
                        Rate & Review
                      </button>
                    )}
                    {Boolean(b.has_review) && (
                      <span className="text-xs text-slate-500 shrink-0">Reviewed</span>
                    )}
                  </div>

                  {reviewBookingId === b.id && (
                    <form
                      onSubmit={handleSubmitReview}
                      className="p-3 bg-[#F8FAF5] border border-slate-200 rounded-lg space-y-2"
                    >
                      <div className="flex items-center gap-3">
                        <label htmlFor={`review-rating-${b.id}`} className="text-xs font-medium text-slate-700">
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

function OwnerDashboard({ user, refreshSignal }: { user: UserAccount; refreshSignal: number }) {
  const [data, setData] = useState<{
    stats: {
      total_equipment: number;
      active_listings: number;
      pending_requests: number;
      confirmed_bookings: number;
      total_earnings: number;
    };
    listings: Array<EquipmentItem & { category_name: string }>;
    bookings: BookingRecord[];
    monthly_series: Array<{ month: string; rentals: number; revenue: number }>;
  } | null>(null);
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add listing state
  const [name, setName] = useState("");
  const [tamilName, setTamilName] = useState("");
  const [categoryId, setCategoryId] = useState("1");
  const [priceHour, setPriceHour] = useState("550");
  const [priceDay, setPriceDay] = useState("3400");
  const [district, setDistrict] = useState("Thanjavur");
  const [town, setTown] = useState("");
  const [condition, setCondition] = useState("Excellent");
  const [description, setDescription] = useState("");
  const [crops, setCrops] = useState("Paddy, Sugarcane");
  const [uploadedImageUrl, setUploadedImageUrl] = useState(
    "/src/assets/images/equip_tractor_rotavator_1796303237658.jpg"
  );
  const [uploading, setUploading] = useState(false);
  const [formMsg, setFormMsg] = useState("");
  const [ownerError, setOwnerError] = useState("");

  // Block date state
  const [blockEquipId, setBlockEquipId] = useState<number | null>(null);
  const [blockDate, setBlockDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));

  const loadOwner = useCallback(async () => {
    try {
      const [oRes, cRes] = await Promise.all([
        apiFetch<typeof data>("/api/owner/overview"),
        apiFetch<{ categories: EquipmentCategory[] }>("/api/categories"),
      ]);
      setData(oRes);
      setCategories(cRes.categories);
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Failed to load owner dashboard.");
    }
  }, []);

  useEffect(() => {
    void loadOwner();
  }, [loadOwner, refreshSignal]);

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    setFormMsg("");
    setOwnerError("");
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await apiFetch<{ image_url: string }>("/api/upload", {
        method: "POST",
        body: fd,
      });
      setUploadedImageUrl(res.image_url);
      setFormMsg("Image uploaded successfully.");
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerError("");
    try {
      await apiFetch("/api/equipment", {
        method: "POST",
        body: JSON.stringify({
          category_id: Number(categoryId),
          name,
          tamil_name: tamilName || name,
          description,
          image_url: uploadedImageUrl,
          price_per_hour: Number(priceHour),
          price_per_day: Number(priceDay),
          district,
          town: town || district,
          village: town || district,
          condition,
          suitable_crops: crops.split(",").map((s) => s.trim()).filter(Boolean),
          suitable_activities: ["Field operations"],
          specifications: { OwnerManaged: "Yes" },
        }),
      });
      setName("");
      setTamilName("");
      setDescription("");
      setShowAddForm(false);
      setFormMsg("Equipment listing published.");
      void loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Failed to create listing.");
    }
  };

  const handleBookingDecision = async (bookingId: number, status: string) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      void loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not update booking status.");
    }
  };

  const handleToggleAvailable = async (item: EquipmentItem) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      void loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not update availability.");
    }
  };

  const handleDeleteListing = async (id: number) => {
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${id}`, { method: "DELETE" });
      void loadOwner();
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not delete listing.");
    }
  };

  const handleBlockDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockEquipId) return;
    setOwnerError("");
    try {
      await apiFetch(`/api/equipment/${blockEquipId}/availability`, {
        method: "POST",
        body: JSON.stringify({ blocked_date: blockDate, reason: "Owner maintenance / reserved" }),
      });
      setBlockEquipId(null);
      setFormMsg(`Blocked ${blockDate} on equipment #${blockEquipId}.`);
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : "Could not block date.");
    }
  };

  if (!data) {
    return <div className="max-w-7xl mx-auto p-8 text-sm text-slate-500">Loading owner dashboard...</div>;
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">
            Equipment Owner Portal {user.is_demo ? "· Demo Owner" : ""}
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">{user.full_name}</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((p) => !p)}
          className="px-4 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          {showAddForm ? "Close Form" : "Add New Equipment"}
        </button>
      </div>

      {ownerError && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
          {ownerError}
        </div>
      )}
      {formMsg && (
        <div role="status" className="p-3 rounded-lg bg-[#DCFCE7] text-[#14532D] text-xs font-medium">
          {formMsg}
        </div>
      )}

      {/* 5 Owner KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Equipment</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {data.stats.total_equipment}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Listings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {data.stats.active_listings}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Requests</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">
            {data.stats.pending_requests}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Confirmed Bookings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {data.stats.confirmed_bookings}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Rental Earnings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D] mt-1">
            ₹{data.stats.total_earnings.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateListing}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">List Agricultural Equipment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="owner-equip-name" className="block text-xs font-medium text-slate-700 mb-1">
                Equipment Name
              </label>
              <input
                id="owner-equip-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mahindra 475 DI Tractor"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="owner-equip-tamil" className="block text-xs font-medium text-slate-700 mb-1">
                Tamil Name (Optional)
              </label>
              <input
                id="owner-equip-tamil"
                type="text"
                value={tamilName}
                onChange={(e) => setTamilName(e.target.value)}
                placeholder="மஹிந்திரா டிராக்டர்"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="owner-equip-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                id="owner-equip-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="owner-equip-hr" className="block text-xs font-medium text-slate-700 mb-1">
                Price per Hour (₹)
              </label>
              <input
                id="owner-equip-hr"
                type="number"
                required
                min={50}
                value={priceHour}
                onChange={(e) => setPriceHour(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="owner-equip-day" className="block text-xs font-medium text-slate-700 mb-1">
                Price per Day (₹)
              </label>
              <input
                id="owner-equip-day"
                type="number"
                required
                min={200}
                value={priceDay}
                onChange={(e) => setPriceDay(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="owner-equip-cond" className="block text-xs font-medium text-slate-700 mb-1">
                Condition
              </label>
              <select
                id="owner-equip-cond"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Excellent">Excellent</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
              </select>
            </div>
            <div>
              <label htmlFor="owner-equip-dist" className="block text-xs font-medium text-slate-700 mb-1">
                District
              </label>
              <select
                id="owner-equip-dist"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="owner-equip-town" className="block text-xs font-medium text-slate-700 mb-1">
                Town / Village
              </label>
              <input
                id="owner-equip-town"
                type="text"
                value={town}
                onChange={(e) => setTown(e.target.value)}
                placeholder="e.g., Vallam"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="owner-equip-crops" className="block text-xs font-medium text-slate-700 mb-1">
                Suitable Crops
              </label>
              <input
                id="owner-equip-crops"
                type="text"
                value={crops}
                onChange={(e) => setCrops(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="owner-equip-desc" className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              id="owner-equip-desc"
              rows={2}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe capacity, attachments included, and operator availability..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
              <Upload className="w-4 h-4 text-[#15803D]" />
              <span>{uploading ? "Uploading..." : "Upload Equipment Photo (JPEG/PNG/WebP)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageUpload(file);
                }}
              />
            </label>
            <button
              type="submit"
              className="px-5 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Publish Listing
            </button>
          </div>
        </form>
      )}

      {/* Monthly Rental Chart + Booking Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Monthly Rental Revenue (₹)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthly_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#15803D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Booking Requests & Active Rentals ({data.bookings.length})
          </h2>
          {data.bookings.length === 0 ? (
            <p className="text-xs text-slate-500">No booking requests yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {data.bookings.map((b) => (
                <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{b.equipment_name}</div>
                    <div className="text-xs text-slate-600">
                      Farmer: {b.farmer_name} ·{" "}
                      <span className="font-mono tabular-nums">
                        {b.booking_date} · {b.duration_value} {b.duration_type} · ₹
                        {b.total_price.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-600">{b.status}</span>
                    {b.status === "Pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleBookingDecision(b.id, "Accepted")}
                          className="p-1.5 bg-[#DCFCE7] text-[#14532D] rounded-md cursor-pointer"
                          title="Accept Request"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleBookingDecision(b.id, "Rejected")}
                          className="p-1.5 bg-red-50 text-red-700 rounded-md cursor-pointer"
                          title="Reject Request"
                        >
                          <XIcon className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {b.status === "Accepted" && (
                      <button
                        type="button"
                        onClick={() => void handleBookingDecision(b.id, "Completed")}
                        className="px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-md cursor-pointer"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Equipment Fleet Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Your Machinery Fleet ({data.listings.length})
        </h2>

        {blockEquipId && (
          <form
            onSubmit={handleBlockDate}
            className="p-3 bg-[#F8FAF5] border border-slate-200 rounded-lg flex flex-wrap items-center gap-3"
          >
            <label htmlFor="owner-block-date" className="text-xs font-medium text-slate-700">
              Block date for Equipment #{blockEquipId}:
            </label>
            <input
              id="owner-block-date"
              type="date"
              value={blockDate}
              onChange={(e) => setBlockDate(e.target.value)}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
            />
            <button
              type="submit"
              className="px-3 py-1 bg-[#15803D] text-white text-xs font-semibold rounded cursor-pointer"
            >
              Confirm Block
            </button>
            <button
              type="button"
              onClick={() => setBlockEquipId(null)}
              className="text-xs text-slate-500 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Equipment</th>
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium">District</th>
                <th className="py-2.5 pr-4 font-medium text-right">Hourly / Daily</th>
                <th className="py-2.5 pr-4 font-medium">Availability</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.listings.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAF5]">
                  <td className="py-3 pr-4 font-semibold text-slate-900">{item.name}</td>
                  <td className="py-3 pr-4 text-slate-600">{item.category_name}</td>
                  <td className="py-3 pr-4 text-slate-600">{item.district}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-900">
                    ₹{item.price_per_hour} / ₹{item.price_per_day}
                  </td>
                  <td className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => void handleToggleAvailable(item)}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                        item.is_available
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.is_available ? "Available" : "Paused"}
                    </button>
                  </td>
                  <td className="py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setBlockEquipId(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" />
                      Block Date
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteListing(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex items-center p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function AdminDashboard({ user, refreshSignal }: { user: UserAccount; refreshSignal: number }) {
  const [tab, setTab] = useState<"verifications" | "reports" | "equipment" | "users" | "bookings">(
    "verifications"
  );
  const [overview, setOverview] = useState<{
    stats: {
      total_farmers: number;
      total_owners: number;
      total_equipment: number;
      total_bookings: number;
      pending_verifications: number;
      open_reports: number;
    };
    users: Array<{
      id: number;
      full_name: string;
      email: string;
      role: string;
      is_demo: number;
      is_active: number;
    }>;
    verifications: Array<{
      owner_user_id: number;
      full_name: string;
      business_name: string;
      district: string;
      document_ref: string;
      notes: string;
      status: string;
    }>;
    reports: Array<{
      id: number;
      equipment_name: string;
      district: string;
      reporter_name: string;
      reason: string;
      details: string;
      status: string;
    }>;
    equipment: Array<{
      id: number;
      name: string;
      category_name: string;
      owner_name: string;
      district: string;
      price_per_hour: number;
      status: string;
    }>;
    bookings: BookingRecord[];
    category_breakdown: Array<{ name: string; count: number }>;
  } | null>(null);

  const [adminError, setAdminError] = useState("");

  const loadAdmin = useCallback(async () => {
    try {
      const res = await apiFetch<typeof overview>("/api/admin/overview");
      setOverview(res);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to load admin overview.");
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin, refreshSignal]);

  const handleVerifyOwner = async (ownerUserId: number, decision: "approved" | "rejected") => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/verifications/${ownerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update verification.");
    }
  };

  const handleResolveReport = async (id: number, status: string, flagEquipment: boolean) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, flagEquipment }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to resolve report.");
    }
  };

  const handleToggleUser = async (id: number, currentActive: number) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/users/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !currentActive }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update user status.");
    }
  };

  const handleEquipStatus = async (id: number, status: string) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/equipment/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      void loadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update equipment status.");
    }
  };

  if (!overview) {
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm text-slate-600">
        {adminError ? (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {adminError}
          </div>
        ) : (
          "Loading admin console..."
        )}
      </div>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#15803D]">
          Platform Governance Console {user.is_demo ? "· Demo Admin" : ""}
        </p>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">FarmShare AI Operations</h1>
      </div>

      {adminError && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          {adminError}
        </div>
      )}

      {/* 6 Admin KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Farmers</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {overview.stats.total_farmers}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Owners</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {overview.stats.total_owners}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Listings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {overview.stats.total_equipment}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Bookings</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {overview.stats.total_bookings}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Verifications</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">
            {overview.stats.pending_verifications}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Open Reports</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-red-600 mt-1">
            {overview.stats.open_reports}
          </div>
        </div>
      </div>

      {/* Category Distribution Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Platform Machinery Coverage Across 8 Categories
        </h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={overview.category_breakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#15803D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          {[
            { id: "verifications", label: `Owner Verifications (${overview.verifications.length})` },
            { id: "reports", label: `Reported Listings (${overview.reports.length})` },
            { id: "equipment", label: `Equipment (${overview.equipment.length})` },
            { id: "users", label: `Users (${overview.users.length})` },
            { id: "bookings", label: `Bookings (${overview.bookings.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === t.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
          {tab === "verifications" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Owner / Business</th>
                  <th className="py-2 pr-4">District</th>
                  <th className="py-2 pr-4">Document Ref</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.verifications.map((v) => (
                  <tr key={v.owner_user_id}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-900">{v.business_name}</div>
                      <div className="text-slate-500">{v.full_name}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{v.district}</td>
                    <td className="py-3 pr-4 font-mono text-slate-700">{v.document_ref}</td>
                    <td className="py-3 pr-4 font-medium">{v.status}</td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleVerifyOwner(v.owner_user_id, "approved")}
                        className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVerifyOwner(v.owner_user_id, "rejected")}
                        className="px-2.5 py-1 bg-red-50 text-red-700 font-semibold rounded cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "reports" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Listing</th>
                  <th className="py-2 pr-4">Reporter</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.reports.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {r.equipment_name} ({r.district})
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{r.reporter_name}</td>
                    <td className="py-3 pr-4 text-slate-700">
                      <div>{r.reason}</div>
                      <div className="text-slate-500">{r.details}</div>
                    </td>
                    <td className="py-3 pr-4 font-medium">{r.status}</td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(r.id, "resolved", false)}
                        className="px-2.5 py-1 bg-[#DCFCE7] text-[#14532D] font-semibold rounded cursor-pointer"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(r.id, "resolved", true)}
                        className="px-2.5 py-1 bg-red-50 text-red-700 font-semibold rounded cursor-pointer"
                      >
                        Flag Listing
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "equipment" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Equipment</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Owner</th>
                  <th className="py-2 pr-4">Rate</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.equipment.map((eq) => (
                  <tr key={eq.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{eq.name}</td>
                    <td className="py-3 pr-4 text-slate-600">{eq.category_name}</td>
                    <td className="py-3 pr-4 text-slate-600">
                      {eq.owner_name} · {eq.district}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums">₹{eq.price_per_hour}/hr</td>
                    <td className="py-3 pr-4 font-medium">{eq.status}</td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleEquipStatus(eq.id, "active")}
                        className="px-2 py-1 bg-[#DCFCE7] text-[#14532D] rounded cursor-pointer"
                      >
                        Active
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleEquipStatus(eq.id, "flagged")}
                        className="px-2 py-1 bg-red-50 text-red-700 rounded cursor-pointer"
                      >
                        Flag
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "users" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">State</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {u.full_name} {u.is_demo ? "(Demo)" : ""}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-3 pr-4 capitalize">{u.role}</td>
                    <td className="py-3 pr-4">{u.is_active ? "Active" : "Deactivated"}</td>
                    <td className="py-3 text-right">
                      {u.role !== "admin" && (
                        <button
                          type="button"
                          onClick={() => void handleToggleUser(u.id, u.is_active)}
                          className="px-2.5 py-1 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === "bookings" && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Equipment</th>
                  <th className="py-2 pr-4">Farmer</th>
                  <th className="py-2 pr-4">Owner</th>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4 text-right">Total</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">{b.equipment_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{b.farmer_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{b.owner_name}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums">{b.booking_date}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      ₹{b.total_price.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 text-right font-medium">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
