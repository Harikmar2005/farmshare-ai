import { ChevronLeft, ChevronRight } from "lucide-react";
import { lazy, Suspense } from "react";

import type { EquipmentItem, PaginationMeta } from "../../types.ts";
import { EquipmentGridCard, EquipmentListRow } from "../MarketplaceEquipmentCard.tsx";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";

const EquipmentMap = lazy(() => import("../EquipmentMap.tsx"));

/** Props for MarketplaceResults rendering loading skeletons, map, list/grid views, and pagination. */
export interface MarketplaceResultsProps {
  loading: boolean;
  viewMode: "grid" | "list" | "map";
  lowBandwidth: boolean;
  equipment: EquipmentItem[];
  pagination: PaginationMeta;
  onSelectEquipment: (id: number) => void;
  onViewModeChange: (mode: "grid" | "list" | "map") => void;
  onToggleLowBandwidth?: () => void;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
}

/** Renders equipment search results in Grid, List, or lazy Map view with pagination. */
export function MarketplaceResults({
  loading,
  viewMode,
  lowBandwidth,
  equipment,
  pagination,
  onSelectEquipment,
  onViewModeChange,
  onToggleLowBandwidth,
  onResetFilters,
  onPageChange,
}: MarketplaceResultsProps) {
  if (loading) {
    return (
      <div aria-busy="true" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div
            key={n}
            className="bg-white border border-slate-200 rounded-xl h-80 animate-pulse motion-reduce:animate-none"
          />
        ))}
      </div>
    );
  }

  if (viewMode === "map") {
    if (lowBandwidth) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">
            Map tiles are paused in Low-Data Mode
          </p>
          <p className="text-xs text-slate-600">
            Use List view or distance-sorted Grid view to save data, or switch back to Standard View
            to load the interactive OpenStreetMap.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => onViewModeChange("list")}>
              Switch to List view
            </Button>
            {onToggleLowBandwidth && (
              <Button variant="primary" onClick={onToggleLowBandwidth}>
                Load Standard Map View
              </Button>
            )}
          </div>
        </div>
      );
    }

    return (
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
          onSwitchToList={() => onViewModeChange("list")}
        />
      </Suspense>
    );
  }

  if (equipment.length === 0) {
    return (
      <EmptyState
        title="No equipment matches your current filters"
        description="Try switching district to All or clearing your search keyword."
        className="p-12"
        action={
          <Button variant="primary" onClick={onResetFilters}>
            Reset Filters
          </Button>
        }
      />
    );
  }

  return (
    <>
      {viewMode === "list" ? (
        <ul
          aria-label="Agricultural equipment list view"
          className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200"
        >
          {equipment.map((item) => (
            <EquipmentListRow key={item.id} item={item} onSelectEquipment={onSelectEquipment} />
          ))}
        </ul>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {equipment.map((item) => (
            <EquipmentGridCard
              key={item.id}
              item={item}
              lowBandwidth={lowBandwidth}
              onSelectEquipment={onSelectEquipment}
            />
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
              onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(Math.min(pagination.totalPages, pagination.page + 1))}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </>
  );
}
