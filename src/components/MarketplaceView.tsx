import { useState } from "react";

import { MarketplaceFilters } from "./marketplace/MarketplaceFilters.tsx";
import { MarketplaceHero } from "./marketplace/MarketplaceHero.tsx";
import { MarketplaceResults } from "./marketplace/MarketplaceResults.tsx";
import { useEquipmentSearch } from "./marketplace/useEquipmentSearch.ts";
import type { AppSection } from "./Navbar.tsx";
import { ErrorMessage } from "./ui/ErrorMessage.tsx";

/** Props for the equipment marketplace storefront and discovery grid. */
export interface MarketplaceViewProps {
  /** Initial district filter prefilled from the farmer profile or "All". */
  defaultDistrict?: string;
  /** Whether low-bandwidth icon mode is currently enabled. */
  lowBandwidth?: boolean;
  /** Toggles low-bandwidth mode on or off. */
  onToggleLowBandwidth?: () => void;
  /** Opens the detail and booking modal for a selected equipment ID. */
  onSelectEquipment: (id: number) => void;
  /** Navigates to another top-level application section. */
  onNavigate: (section: AppSection) => void;
}

/** Primary marketplace storefront with debounced search, category filters, and grid/list/map modes. */
export function MarketplaceView({
  defaultDistrict = "All",
  lowBandwidth = false,
  onToggleLowBandwidth,
  onSelectEquipment,
  onNavigate,
}: MarketplaceViewProps) {
  const search = useEquipmentSearch(defaultDistrict);
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return window.sessionStorage.getItem("farmshare_onboarding_dismissed") !== "true";
    } catch {
      return true;
    }
  });

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      window.sessionStorage.setItem("farmshare_onboarding_dismissed", "true");
    } catch {
      // Ignore storage access restrictions
    }
  };

  return (
    <div className="space-y-10 pb-12">
      <MarketplaceHero
        searchInput={search.searchInput}
        onSearchInputChange={search.setSearchInput}
        onSubmitSearch={search.submitSearch}
        lowBandwidth={lowBandwidth}
        showOnboarding={showOnboarding}
        onDismissOnboarding={dismissOnboarding}
        onNavigate={onNavigate}
      />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <MarketplaceFilters
          categories={search.categories}
          selectedCategory={search.selectedCategory}
          onSelectCategory={search.setSelectedCategory}
          selectedDistrict={search.selectedDistrict}
          onSelectDistrict={search.handleDistrictChange}
          nearDistrict={search.nearDistrict}
          onSelectNearDistrict={search.setNearDistrict}
          sortBy={search.sortBy}
          onSortChange={search.setSortBy}
          availableOnly={search.availableOnly}
          onAvailableOnlyChange={search.setAvailableOnly}
          viewMode={search.viewMode}
          onViewModeChange={search.setViewMode}
          lowBandwidth={lowBandwidth}
          onToggleLowBandwidth={onToggleLowBandwidth}
          visibleCount={search.equipment.length}
          totalCount={search.pagination.total}
        />

        <ErrorMessage message={search.fetchError} className="p-4 rounded-xl" />

        <MarketplaceResults
          loading={search.loading}
          viewMode={search.viewMode}
          lowBandwidth={lowBandwidth}
          equipment={search.equipment}
          pagination={search.pagination}
          onSelectEquipment={onSelectEquipment}
          onViewModeChange={search.setViewMode}
          onToggleLowBandwidth={onToggleLowBandwidth}
          onResetFilters={search.handleResetFilters}
          onPageChange={search.setPage}
        />
      </section>
    </div>
  );
}
