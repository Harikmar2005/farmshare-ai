import { useEffect, useState } from "react";

import { apiFetch } from "../../../lib/api.ts";
import type { AdminOverviewData, AdminTab } from "./types.ts";

/** Manages admin governance overview fetching and moderation mutations. */
export function useAdminDashboard(refreshSignal: number) {
  const [tab, setTab] = useState<AdminTab>("verifications");
  const [showChartTable, setShowChartTable] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [adminError, setAdminError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<AdminOverviewData>("/api/admin/overview")
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (active) {
          setAdminError(err instanceof Error ? err.message : "Failed to load admin overview.");
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const reloadAdmin = () => setReloadTick((t) => t + 1);

  const handleVerifyOwner = async (ownerUserId: number, decision: "approved" | "rejected") => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/verifications/${ownerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      reloadAdmin();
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
      reloadAdmin();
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
      reloadAdmin();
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
      reloadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update equipment status.");
    }
  };

  const handleVerifyEquipDoc = async (id: number, decision: "verified" | "rejected") => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/equipment/${id}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      reloadAdmin();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : "Failed to review equipment registration document."
      );
    }
  };

  const handleResolveDispute = async (
    id: number,
    status: "investigating" | "resolved" | "dismissed",
    resolutionNote: string
  ) => {
    setAdminError("");
    try {
      await apiFetch(`/api/admin/disputes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, resolution_note: resolutionNote }),
      });
      reloadAdmin();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : "Failed to update dispute status.");
    }
  };

  return {
    tab,
    setTab,
    showChartTable,
    toggleChartTable: () => setShowChartTable((prev) => !prev),
    overview,
    adminError,
    handleVerifyOwner,
    handleResolveReport,
    handleToggleUser,
    handleEquipStatus,
    handleVerifyEquipDoc,
    handleResolveDispute,
  };
}
