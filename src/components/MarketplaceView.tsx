import { useCallback, useEffect, useState } from "react";
import { Search, Map as MapIcon, LayoutGrid, Mic, Sparkles, Star, MapPin } from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type { EquipmentCategory, EquipmentItem } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";
import { EquipmentMap } from "./EquipmentMap.tsx";
import type { AppSection } from "./Navbar.tsx";

interface MarketplaceViewProps {
  defaultDistrict?: string;
  onSelectEquipment: (id: number) => void;
  onNavigate: (section: AppSection) => void;
}

const DISTRICTS = ["All", "Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];

export function MarketplaceView({
  defaultDistrict = "All",
  onSelectEquipment,
  onNavigate,
}: MarketplaceViewProps) {
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState(defaultDistrict);
  const [nearDistrict, setNearDistrict] = useState(
    defaultDistrict === "All" ? "Thanjavur" : defaultDistrict
  );
  const [sortBy, setSortBy] = useState("distance");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");

  useEffect(() => {
    apiFetch<{ categories: EquipmentCategory[] }>("/api/categories")
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  const loadEquipment = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (selectedCategory !== "all") params.set("category", selectedCategory);
      if (selectedDistrict !== "All") params.set("district", selectedDistrict);
      params.set("nearDistrict", selectedDistrict === "All" ? nearDistrict : selectedDistrict);
      params.set("sort", sortBy);
      if (availableOnly) params.set("availableOnly", "true");

      const res = await apiFetch<{ equipment: EquipmentItem[] }>(
        `/api/equipment?${params.toString()}`
      );
      setEquipment(res.equipment);
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategory, selectedDistrict, nearDistrict, sortBy, availableOnly]);

  useEffect(() => {
    void loadEquipment();
  }, [loadEquipment]);

  return (
    <div className="space-y-10 pb-12">
      {/* Split Storefront Hero */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#15803D]">
                Share Equipment. Empower Farmers. Grow Together.
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mt-2 tracking-tight text-balance">
                Community agricultural machinery sharing across Tamil Nadu
              </h1>
              <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed max-w-xl">
                Discover tractors, rice transplanters, solar pumps, drone sprayers, harvesters, and small hand tools from verified local owners at transparent hourly and daily rates.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadEquipment();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tractor, drone, solar pump, paddy, Thanjavur..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-[#F8FAF5] focus:bg-white focus:outline-none focus:border-[#15803D]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Search Machinery
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("ai-matcher")}
                className="px-4 py-2 bg-[#DCFCE7] hover:bg-emerald-200 text-[#14532D] text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                AI Equipment Matcher
              </button>
              <button
                type="button"
                onClick={() => onNavigate("voice-ai")}
                className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#15803D]" />
                Farm Voice AI (தமிழ்)
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 h-64 sm:h-80 lg:h-full min-h-[280px]">
              <img
                src="/src/assets/images/hero_farmland_tn_1796303239560.jpg"
                alt="Paddy field cultivation in Thanjavur, Tamil Nadu"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-5">
                <div className="text-white">
                  <div className="text-xs text-emerald-200">
                    Demonstration Dataset · 7 Tamil Nadu Districts
                  </div>
                  <div className="text-base font-semibold mt-0.5">
                    28 machines across 8 agricultural categories ready for booking
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Marketplace Discovery Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Category Filter Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-slate-900">
              Browse Agricultural Equipment
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "grid" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === "map" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                Map View
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedCategory === "all"
                  ? "bg-[#15803D] text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:border-[#15803D]"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedCategory === cat.slug
                    ? "bg-[#15803D] text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:border-[#15803D]"
                }`}
              >
                {cat.name} ({cat.equipment_count})
              </button>
            ))}
          </div>
        </div>

        {/* Location, Sort, Availability Filter Toolbar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">District:</label>
            <select
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                if (e.target.value !== "All") setNearDistrict(e.target.value);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
            >
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">Distance From:</label>
            <select
              value={nearDistrict}
              onChange={(e) => setNearDistrict(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
            >
              {DISTRICTS.filter((d) => d !== "All").map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">Sort:</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
            >
              <option value="distance">Nearest First</option>
              <option value="price_asc">Lowest Hourly Price</option>
              <option value="price_desc">Highest Hourly Price</option>
              <option value="rating">Highest Rated Owner</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="rounded border-slate-300 text-[#15803D]"
            />
            <span>Available now only</span>
          </label>

          <div className="ml-auto text-xs font-mono tabular-nums text-slate-500">
            {equipment.length} listings
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl h-80 animate-pulse" />
            ))}
          </div>
        ) : viewMode === "map" ? (
          <EquipmentMap equipment={equipment} onSelectEquipment={onSelectEquipment} />
        ) : equipment.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              No equipment matches your current filters
            </h3>
            <p className="text-sm text-slate-500">
              Try switching district to All or clearing your search keyword.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedCategory("all");
                setSelectedDistrict("All");
                setAvailableOnly(false);
              }}
              className="mt-2 px-4 py-2 bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {equipment.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div>
                  <EquipmentVisual
                    imageUrl={item.image_url}
                    imageKind={item.image_kind}
                    name={item.name}
                    categorySlug={item.category_slug}
                    className="w-full h-48"
                  />

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        {item.category_name} · {item.condition}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 shrink-0">
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        {item.rating_avg.toFixed(1)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 leading-snug">
                      {item.name}
                    </h3>

                    <p className="text-xs text-[#15803D] truncate">{item.tamil_name}</p>

                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                      {item.town}, {item.district}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 shrink-0">
                      {item.distance_km} km
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="font-mono tabular-nums">
                      <span className="text-base font-bold text-slate-900">
                        ₹{item.price_per_hour}
                      </span>
                      <span className="text-xs text-slate-500">/hr</span>
                      <span className="text-xs text-slate-400 mx-1.5">·</span>
                      <span className="text-xs font-semibold text-slate-700">
                        ₹{item.price_per_day}/day
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectEquipment(item.id)}
                      className="px-3.5 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Inspect & Book
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
