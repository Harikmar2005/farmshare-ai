import { Suspense, lazy, useEffect, useState } from "react";
import {
  Search,
  Map as MapIcon,
  LayoutGrid,
  List,
  Mic,
  Sparkles,
  Star,
  MapPin,
  Wifi,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type { EquipmentCategory, EquipmentItem, PaginationMeta } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";
import type { AppSection } from "./Navbar.tsx";

const EquipmentMap = lazy(() => import("./EquipmentMap.tsx"));

interface MarketplaceViewProps {
  defaultDistrict?: string;
  lowBandwidth?: boolean;
  onToggleLowBandwidth?: () => void;
  onSelectEquipment: (id: number) => void;
  onNavigate: (section: AppSection) => void;
}

const DISTRICTS = ["All", "Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];
const PAGE_SIZE = 12;

export function MarketplaceView({
  defaultDistrict = "All",
  lowBandwidth = false,
  onToggleLowBandwidth,
  onSelectEquipment,
  onNavigate,
}: MarketplaceViewProps) {
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedDistrict, setSelectedDistrict] = useState(defaultDistrict);
  const [nearDistrict, setNearDistrict] = useState(
    defaultDistrict === "All" ? "Thanjavur" : defaultDistrict
  );
  const [sortBy, setSortBy] = useState("distance");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"grid" | "list" | "map">("grid");

  useEffect(() => {
    apiFetch<{ categories: EquipmentCategory[] }>("/api/categories", {
      dedupeKey: "categories",
    })
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (selectedDistrict !== "All") params.set("district", selectedDistrict);
    params.set("nearDistrict", selectedDistrict === "All" ? nearDistrict : selectedDistrict);
    params.set("sort", sortBy);
    if (availableOnly) params.set("availableOnly", "true");
    params.set("page", String(viewMode === "map" ? 1 : page));
    params.set("limit", String(viewMode === "map" ? 50 : PAGE_SIZE));

    apiFetch<{
      equipment: EquipmentItem[];
      pagination?: PaginationMeta;
    }>(`/api/equipment?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setFetchError("");
        setEquipment(res.equipment);
        if (res.pagination) {
          setPagination(res.pagination);
        } else {
          setPagination({
            page: 1,
            limit: PAGE_SIZE,
            total: res.equipment.length,
            totalPages: 1,
          });
        }
      })
      .catch((err) => {
        if (active && (err as { name?: string })?.name !== "AbortError") {
          setFetchError(err instanceof Error ? err.message : "Could not load equipment listings.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [search, selectedCategory, selectedDistrict, nearDistrict, sortBy, availableOnly, page, viewMode]);

  const handleResetFilters = () => {
    setSearch("");
    setSelectedCategory("all");
    setSelectedDistrict("All");
    setAvailableOnly(false);
    setPage(1);
  };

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
                setPage(1);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <label htmlFor="marketplace-search" className="sr-only">
                  Search agricultural machinery, crops, or districts
                </label>
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2"
                />
                <input
                  id="marketplace-search"
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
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
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                AI Equipment Matcher
              </button>
              <button
                type="button"
                onClick={() => onNavigate("voice-ai")}
                className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                Farm Voice AI (தமிழ்)
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            {lowBandwidth ? (
              <div className="rounded-xl border border-slate-200 bg-[#EEF4E9] p-6 h-full min-h-[220px] flex flex-col justify-center space-y-2">
                <div className="text-xs font-semibold text-[#14532D]">
                  Low-Bandwidth Rural Mode Active
                </div>
                <div className="text-lg font-bold text-slate-900">
                  28 Verified Machines Across 8 Categories & 7 Tamil Nadu Districts
                </div>
                <p className="text-sm text-slate-700">
                  Heavy photos and map tiles are hidden to save mobile data on 2G/3G rural networks. Switch back to Standard View anytime below.
                </p>
              </div>
            ) : (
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
            )}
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
            <div className="flex flex-wrap items-center gap-2">
              {onToggleLowBandwidth && (
                <button
                  type="button"
                  aria-pressed={lowBandwidth}
                  onClick={() => {
                    onToggleLowBandwidth();
                    if (!lowBandwidth && viewMode === "map") {
                      setViewMode("grid");
                    }
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    lowBandwidth
                      ? "bg-[#14532D] text-white border-[#14532D]"
                      : "bg-white text-slate-700 border-slate-300 hover:border-[#15803D]"
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                  {lowBandwidth ? "Low-Data Mode: On" : "Low-Data Mode"}
                </button>
              )}

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Equipment view mode">
                <button
                  type="button"
                  aria-pressed={viewMode === "grid"}
                  onClick={() => setViewMode("grid")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    viewMode === "grid" ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  Grid
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "list"}
                  onClick={() => setViewMode("list")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    viewMode === "list" ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  List view
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "map"}
                  onClick={() => setViewMode("map")}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    viewMode === "map" ? "bg-white text-slate-900 shadow-xs" : "text-slate-700"
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  Map View
                </button>
              </div>
            </div>
          </div>

          <div
            role="group"
            aria-label="Equipment categories"
            className="flex items-center gap-2 overflow-x-auto pb-1"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => {
                setSelectedCategory("all");
                setPage(1);
              }}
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
                aria-pressed={selectedCategory === cat.slug}
                onClick={() => {
                  setSelectedCategory(cat.slug);
                  setPage(1);
                }}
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
            <label htmlFor="filter-district" className="text-xs font-medium text-slate-700">
              District:
            </label>
            <select
              id="filter-district"
              value={selectedDistrict}
              onChange={(e) => {
                setSelectedDistrict(e.target.value);
                if (e.target.value !== "All") setNearDistrict(e.target.value);
                setPage(1);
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
            <label htmlFor="filter-near-district" className="text-xs font-medium text-slate-700">
              Distance From:
            </label>
            <select
              id="filter-near-district"
              value={nearDistrict}
              onChange={(e) => {
                setNearDistrict(e.target.value);
                setPage(1);
              }}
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
            <label htmlFor="filter-sort" className="text-xs font-medium text-slate-700">
              Sort:
            </label>
            <select
              id="filter-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
            >
              <option value="distance">Nearest First</option>
              <option value="price_asc">Lowest Hourly Price</option>
              <option value="price_desc">Highest Hourly Price</option>
              <option value="rating">Highest Rated Owner</option>
            </select>
          </div>

          <label
            htmlFor="filter-available-only"
            className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
          >
            <input
              id="filter-available-only"
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => {
                setAvailableOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 text-[#15803D]"
            />
            <span>Available now only</span>
          </label>

          <div aria-live="polite" className="ml-auto text-xs font-mono tabular-nums text-slate-600">
            Showing {equipment.length} of {pagination.total} listings
          </div>
        </div>

        {fetchError && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {fetchError}
          </div>
        )}

        {loading ? (
          <div aria-busy="true" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl h-80 animate-pulse motion-reduce:animate-none" />
            ))}
          </div>
        ) : viewMode === "map" ? (
          lowBandwidth ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                Map tiles are paused in Low-Data Mode
              </p>
              <p className="text-xs text-slate-600">
                Use List view or distance-sorted Grid view to save data, or switch back to Standard View to load the interactive OpenStreetMap.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className="px-4 py-2 border border-slate-300 bg-white text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Switch to List view
                </button>
                {onToggleLowBandwidth && (
                  <button
                    type="button"
                    onClick={onToggleLowBandwidth}
                    className="px-4 py-2 bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Load Standard Map View
                  </button>
                )}
              </div>
            </div>
          ) : (
            <Suspense
              fallback={
                <div
                  role="status"
                  aria-live="polite"
                  className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600"
                >
                  Loading interactive map...
                </div>
              }
            >
              <EquipmentMap
                equipment={equipment}
                onSelectEquipment={onSelectEquipment}
                onSwitchToList={() => setViewMode("list")}
              />
            </Suspense>
          )
        ) : equipment.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              No equipment matches your current filters
            </h3>
            <p className="text-sm text-slate-600">
              Try switching district to All or clearing your search keyword.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-2 px-4 py-2 bg-[#15803D] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {viewMode === "list" ? (
              <ul
                aria-label="Agricultural equipment list view"
                className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200"
              >
                {equipment.map((item) => (
                  <li
                    key={item.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAF5]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{item.category_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.condition}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-800">
                          <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                          {item.rating_avg.toFixed(1)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.is_available
                              ? "font-medium text-[#14532D]"
                              : "font-medium text-slate-700"
                          }
                        >
                          {item.is_available ? "Available" : "Occupied"}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {item.name}
                      </h3>
                      <p className="text-xs font-medium text-[#15803D]">{item.tamil_name}</p>
                      <p className="text-xs text-slate-700">
                        {item.town}, {item.district} ({item.distance_km} km) · {item.business_name}
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                      <div className="font-mono tabular-nums text-right">
                        <span className="text-base font-bold text-slate-900">
                          ₹{item.price_per_hour}
                        </span>
                        <span className="text-xs text-slate-600">/hr</span>
                        <span className="text-xs text-slate-600 mx-1.5">·</span>
                        <span className="text-xs font-semibold text-slate-700">
                          ₹{item.price_per_day}/day
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectEquipment(item.id)}
                        className="px-3.5 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Inspect & Book
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {equipment.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <div>
                      <EquipmentVisual
                        imageUrl={item.image_url}
                        imageKind={item.image_kind}
                        name={item.name}
                        categorySlug={item.category_slug}
                        lowBandwidth={lowBandwidth}
                        className={lowBandwidth ? "w-full h-32" : "w-full h-48"}
                      />

                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                          <span className="truncate">
                            {item.category_name} · {item.condition}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-800 shrink-0">
                            <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                            {item.rating_avg.toFixed(1)}
                          </span>
                        </div>

                        <h3 className="text-base font-semibold text-slate-900 leading-snug">
                          {item.name}
                        </h3>

                        <p className="text-xs font-medium text-[#15803D] truncate">{item.tamil_name}</p>

                        <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
                          {item.town}, {item.district}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {item.distance_km} km
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="font-mono tabular-nums">
                          <span className="text-base font-bold text-slate-900">
                            ₹{item.price_per_hour}
                          </span>
                          <span className="text-xs text-slate-600">/hr</span>
                          <span className="text-xs text-slate-600 mx-1.5">·</span>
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

            {pagination.totalPages > 1 && (
              <nav
                aria-label="Equipment pagination"
                className="flex items-center justify-between pt-4 border-t border-slate-200"
              >
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
