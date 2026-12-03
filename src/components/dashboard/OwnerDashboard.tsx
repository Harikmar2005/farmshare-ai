import { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Plus, Trash2, Upload, Calendar } from "lucide-react";
import { apiFetch } from "../../lib/api.ts";
import type {
  BookingRecord,
  EquipmentCategory,
  EquipmentItem,
  UserAccount,
} from "../../types.ts";
import { StatCard } from "./StatCard.tsx";
import { OwnerBookingList } from "./BookingTable.tsx";
import { TAMIL_NADU_DISTRICTS } from "./FarmerDashboard.tsx";

export interface OwnerDashboardProps {
  user: UserAccount;
  refreshSignal: number;
}

export function OwnerDashboard({ user, refreshSignal }: OwnerDashboardProps) {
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
  const [blockDate, setBlockDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<typeof data>("/api/owner/overview"),
      apiFetch<{ categories: EquipmentCategory[] }>("/api/categories"),
    ])
      .then(([oRes, cRes]) => {
        if (!active) return;
        setData(oRes);
        setCategories(cRes.categories);
      })
      .catch((err) => {
        if (active) {
          setOwnerError(err instanceof Error ? err.message : "Failed to load owner dashboard.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const loadOwner = () => setReloadTick((t) => t + 1);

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
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm text-slate-600">
        {ownerError ? (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {ownerError}
          </div>
        ) : (
          "Loading owner dashboard..."
        )}
      </div>
    );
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
          aria-expanded={showAddForm}
          aria-controls="owner-add-equipment-form"
          onClick={() => setShowAddForm((p) => !p)}
          className="px-4 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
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
        <StatCard label="Total Equipment" value={data.stats.total_equipment} />
        <StatCard
          label="Active Listings"
          value={data.stats.active_listings}
          valueClassName="text-[#15803D]"
        />
        <StatCard
          label="Pending Requests"
          value={data.stats.pending_requests}
          valueClassName="text-amber-700"
        />
        <StatCard label="Confirmed Bookings" value={data.stats.confirmed_bookings} />
        <StatCard
          label="Rental Earnings"
          value={`₹${data.stats.total_earnings.toLocaleString("en-IN")}`}
          valueClassName="text-[#14532D]"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {showAddForm && (
        <form
          id="owner-add-equipment-form"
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
                {TAMIL_NADU_DISTRICTS.map((d) => (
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
              <Upload className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              <span>{uploading ? "Uploading..." : "Upload Equipment Photo (JPEG/PNG/WebP)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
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
          <OwnerBookingList
            bookings={data.bookings}
            onDecision={(id, status) => void handleBookingDecision(id, status)}
          />
        </div>
      </div>

      {/* Equipment Fleet Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Your Machinery Fleet ({data.listings.length})
        </h2>

        {blockEquipId && (
          <form
            id="owner-block-date-form"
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
              className="text-xs text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600">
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
                      aria-expanded={blockEquipId === item.id}
                      aria-controls="owner-block-date-form"
                      onClick={() => setBlockEquipId(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" aria-hidden="true" />
                      Block Date
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteListing(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex items-center p-1.5 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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
