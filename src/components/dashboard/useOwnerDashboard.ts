import { useEffect, useState } from "react";

import { apiFetch, runAsyncAction } from "../../lib/api.ts";
import { getErrorMessage } from "../../lib/formatters.ts";
import type {
  BookingRecord,
  EquipmentCategory,
  EquipmentItem,
  GroupBookingRecord,
} from "../../types.ts";

/** Owner dashboard API response payload. */
export interface OwnerOverviewResponse {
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
}

/** Manages owner fleet overview, category loading, booking decisions, and listing actions. */
export function useOwnerDashboard(refreshSignal: number) {
  const [data, setData] = useState<OwnerOverviewResponse | null>(null);
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [groupBookings, setGroupBookings] = useState<GroupBookingRecord[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [formMsg, setFormMsg] = useState("");
  const [ownerError, setOwnerError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<OwnerOverviewResponse>("/api/owner/overview"),
      apiFetch<{ categories: EquipmentCategory[] }>("/api/categories"),
      apiFetch<{ group_bookings: GroupBookingRecord[] }>("/api/group-bookings"),
    ])
      .then(([oRes, cRes, gRes]) => {
        if (!active) return;
        setData(oRes);
        setCategories(cRes.categories);
        setGroupBookings(gRes.group_bookings || []);
      })
      .catch((err) => {
        if (active) {
          setOwnerError(getErrorMessage(err, "Failed to load owner dashboard."));
        }
      });
    return () => {
      active = false;
    };
  }, [refreshSignal, reloadTick]);

  const loadOwner = () => setReloadTick((t) => t + 1);

  const handleBookingDecision = (bookingId: number, status: string) =>
    runAsyncAction(setOwnerError, "Could not update booking status.", async () => {
      await apiFetch(`/api/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      loadOwner();
    });

  const handleGroupAction = (groupId: number, action: "confirm" | "cancel") =>
    runAsyncAction(setOwnerError, "Could not update group booking.", async () => {
      await apiFetch(`/api/group-bookings/${groupId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setFormMsg(
        action === "confirm"
          ? `Group booking #${groupId} confirmed.`
          : `Group booking #${groupId} cancelled.`
      );
      loadOwner();
    });

  const handleToggleAvailable = (item: EquipmentItem) =>
    runAsyncAction(setOwnerError, "Could not update availability.", async () => {
      await apiFetch(`/api/equipment/${item.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_available: !item.is_available }),
      });
      loadOwner();
    });

  const handleDeleteListing = (id: number) =>
    runAsyncAction(setOwnerError, "Could not delete listing.", async () => {
      await apiFetch(`/api/equipment/${id}`, { method: "DELETE" });
      loadOwner();
    });

  const handleBlockDate = (equipmentId: number, blockDate: string) =>
    runAsyncAction(setOwnerError, "Could not block date.", async () => {
      await apiFetch(`/api/equipment/${equipmentId}/availability`, {
        method: "POST",
        body: JSON.stringify({ blocked_date: blockDate, reason: "Owner maintenance / reserved" }),
      });
      setFormMsg(`Blocked ${blockDate} on equipment #${equipmentId}.`);
    });

  const handleSubmitDocRef = (equipmentId: number, docReference: string) =>
    runAsyncAction(setOwnerError, "Could not submit document reference.", async () => {
      await apiFetch(`/api/equipment/${equipmentId}/verification`, {
        method: "PATCH",
        body: JSON.stringify({ doc_reference: docReference }),
      });
      setFormMsg(`Submitted verification document for equipment #${equipmentId}.`);
      loadOwner();
    });

  return {
    data,
    categories,
    groupBookings,
    showAddForm,
    setShowAddForm,
    formMsg,
    setFormMsg,
    ownerError,
    setOwnerError,
    loadOwner,
    handleBookingDecision,
    handleGroupAction,
    handleToggleAvailable,
    handleDeleteListing,
    handleBlockDate,
    handleSubmitDocRef,
  };
}
