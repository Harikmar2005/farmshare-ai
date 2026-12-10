import { useEffect, useState } from "react";

import { apiFetch, runAsyncAction } from "../../../lib/api.ts";
import { getErrorMessage } from "../../../lib/formatters.ts";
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
          setAdminError(getErrorMessage(err, "Failed to load admin overview."));
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const reloadAdmin = () => setReloadTick((t) => t + 1);

  const handleVerifyOwner = async (ownerUserId: number, decision: "approved" | "rejected") => {
    await runAsyncAction(setAdminError, "Failed to update verification.", async () => {
      await apiFetch(`/api/admin/verifications/${ownerUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      reloadAdmin();
    });
  };

  const handleResolveReport = async (id: number, status: string, flagEquipment: boolean) => {
    await runAsyncAction(setAdminError, "Failed to resolve report.", async () => {
      await apiFetch(`/api/admin/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, flagEquipment }),
      });
      reloadAdmin();
    });
  };

  const handleToggleUser = async (id: number, currentActive: number) => {
    await runAsyncAction(setAdminError, "Failed to update user status.", async () => {
      await apiFetch(`/api/admin/users/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !currentActive }),
      });
      reloadAdmin();
    });
  };

  const handleEquipStatus = async (id: number, status: string) => {
    await runAsyncAction(setAdminError, "Failed to update equipment status.", async () => {
      await apiFetch(`/api/admin/equipment/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      reloadAdmin();
    });
  };

  const handleVerifyEquipDoc = async (id: number, decision: "verified" | "rejected") => {
    await runAsyncAction(
      setAdminError,
      "Failed to review equipment registration document.",
      async () => {
        await apiFetch(`/api/admin/equipment/${id}/verification`, {
          method: "PATCH",
          body: JSON.stringify({ decision }),
        });
        reloadAdmin();
      }
    );
  };

  const handleResolveDispute = async (
    id: number,
    status: "investigating" | "resolved" | "dismissed",
    resolutionNote: string
  ) => {
    await runAsyncAction(setAdminError, "Failed to update dispute status.", async () => {
      await apiFetch(`/api/admin/disputes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, resolution_note: resolutionNote }),
      });
      reloadAdmin();
    });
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
