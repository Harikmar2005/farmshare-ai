import { LayoutGrid, List, Map as MapIcon, Wifi } from "lucide-react";

import type { EquipmentCategory } from "../../types.ts";
import { MARKETPLACE_DISTRICTS } from "./useEquipmentSearch.ts";

/** Props for MarketplaceFilters controlling view modes, categories, districts, sorting, and count. */
export interface MarketplaceFiltersProps {
  categories: EquipmentCategory[];
  selectedCategory: string;
  onSelectCategory: (slug: string) => void;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  nearDistrict: string;
  onSelectNearDistrict: (district: string) => void;
  sortBy: string;
  onSortChange: (sort: string) => void;
  availableOnly: boolean;
  onAvailableOnlyChange: (checked: boolean) => void;
  viewMode: "grid" | "list" | "map";
  onViewModeChange: (mode: "grid" | "list" | "map") => void;
  lowBandwidth: boolean;
  onToggleLowBandwidth?: () => void;
  visibleCount: number;
  totalCount: number;
}

/** Category chips, district/distance/sort dropdowns, and view mode switcher. */
export function MarketplaceFilters({
  categories,
  selectedCategory,
  onSelectCategory,
  selectedDistrict,
  onSelectDistrict,
  nearDistrict,
  onSelectNearDistrict,
  sortBy,
  onSortChange,
  availableOnly,
  onAvailableOnlyChange,
  viewMode,
  onViewModeChange,
  lowBandwidth,
  onToggleLowBandwidth,
  visibleCount,
  totalCount,
}: MarketplaceFiltersProps) {
  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">Browse Agricultural Equipment</h2>
          <div className="flex flex-wrap items-center gap-2">
            {onToggleLowBandwidth && (
              <button
                type="button"
                aria-pressed={lowBandwidth}
                onClick={() => {
                  onToggleLowBandwidth();
                  if (!lowBandwidth && viewMode === "map") {
                    onViewModeChange("grid");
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

            <div
              className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
              role="group"
              aria-label="Equipment view mode"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => onViewModeChange("grid")}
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
                onClick={() => onViewModeChange("list")}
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
                onClick={() => onViewModeChange("map")}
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
            onClick={() => onSelectCategory("all")}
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
              onClick={() => onSelectCategory(cat.slug)}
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

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <label htmlFor="filter-district" className="text-xs font-medium text-slate-700">
            District:
          </label>
          <select
            id="filter-district"
            value={selectedDistrict}
            onChange={(e) => onSelectDistrict(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
          >
            {MARKETPLACE_DISTRICTS.map((d) => (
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
            onChange={(e) => onSelectNearDistrict(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-[#F8FAF5]"
          >
            {MARKETPLACE_DISTRICTS.filter((d) => d !== "All").map((d) => (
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
            onChange={(e) => onSortChange(e.target.value)}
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
            onChange={(e) => onAvailableOnlyChange(e.target.checked)}
            className="rounded border-slate-300 text-[#15803D]"
          />
          <span>Available now only</span>
        </label>

        <div aria-live="polite" className="ml-auto text-xs font-mono tabular-nums text-slate-600">
          Showing {visibleCount} of {totalCount} listings
        </div>
      </div>
    </>
  );
}
