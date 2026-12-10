import { useEffect, useMemo, useState } from "react";

import {
  MAP_VIEW_LIMIT,
  MARKETPLACE_DISTRICTS,
  PAGINATION_DEFAULT_LIMIT,
} from "../../../shared/constants.ts";
import { apiFetch, isAbortError } from "../../lib/api.ts";
import { getErrorMessage } from "../../lib/formatters.ts";
import type { EquipmentCategory, EquipmentItem, PaginationMeta } from "../../types.ts";

export { MARKETPLACE_DISTRICTS };
export const MARKETPLACE_PAGE_SIZE = PAGINATION_DEFAULT_LIMIT;

/** Manages marketplace categories, debounced search, filters, pagination, and equipment fetching. */
export function useEquipmentSearch(defaultDistrict = "All") {
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: MARKETPLACE_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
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
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch<{ categories: EquipmentCategory[] }>("/api/categories", {
      dedupeKey: "categories",
      signal: controller.signal,
    })
      .then((res) => setCategories(res.categories))
      .catch(() => {
        // Categories are optional metadata; equipment results still render cleanly if unavailable.
      });
    return () => controller.abort();
  }, []);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (selectedCategory !== "all") params.set("category", selectedCategory);
    if (selectedDistrict !== "All") params.set("district", selectedDistrict);
    params.set("nearDistrict", selectedDistrict === "All" ? nearDistrict : selectedDistrict);
    params.set("sort", sortBy);
    if (availableOnly) params.set("availableOnly", "true");
    params.set("page", String(viewMode === "map" ? 1 : page));
    params.set("limit", String(viewMode === "map" ? MAP_VIEW_LIMIT : MARKETPLACE_PAGE_SIZE));
    return params.toString();
  }, [
    debouncedSearch,
    selectedCategory,
    selectedDistrict,
    nearDistrict,
    sortBy,
    availableOnly,
    page,
    viewMode,
  ]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    apiFetch<{
      equipment: EquipmentItem[];
      pagination?: PaginationMeta;
    }>(`/api/equipment?${queryString}`, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setFetchError("");
        setEquipment(res.equipment);
        setPagination(
          res.pagination ?? {
            page: 1,
            limit: MARKETPLACE_PAGE_SIZE,
            total: res.equipment.length,
            totalPages: 1,
          }
        );
      })
      .catch((err) => {
        if (active && !isAbortError(err)) {
          setFetchError(getErrorMessage(err, "Could not load equipment listings."));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [queryString]);

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedCategory("all");
    setSelectedDistrict("All");
    setAvailableOnly(false);
    setPage(1);
  };

  const handleDistrictChange = (district: string) => {
    setSelectedDistrict(district);
    if (district !== "All") setNearDistrict(district);
    setPage(1);
  };

  return {
    categories,
    equipment,
    pagination,
    loading,
    fetchError,
    searchInput,
    setSearchInput: (value: string) => {
      setSearchInput(value);
      setPage(1);
    },
    submitSearch: () => {
      setDebouncedSearch(searchInput);
      setPage(1);
    },
    selectedCategory,
    setSelectedCategory: (slug: string) => {
      setSelectedCategory(slug);
      setPage(1);
    },
    selectedDistrict,
    handleDistrictChange,
    nearDistrict,
    setNearDistrict: (district: string) => {
      setNearDistrict(district);
      setPage(1);
    },
    sortBy,
    setSortBy: (sort: string) => {
      setSortBy(sort);
      setPage(1);
    },
    availableOnly,
    setAvailableOnly: (value: boolean) => {
      setAvailableOnly(value);
      setPage(1);
    },
    setPage,
    viewMode,
    setViewMode,
    handleResetFilters,
  };
}
