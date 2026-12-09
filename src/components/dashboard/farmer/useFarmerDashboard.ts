import { type FormEvent, useEffect, useState } from "react";

import { apiFetch } from "../../../lib/api.ts";
import {
  type BookingDisputeRecord,
  type BookingRecord,
  type EquipmentItem,
  type GroupBookingRecord,
  isFarmerProfile,
  type UserAccount,
} from "../../../types.ts";

interface UseFarmerDashboardParams {
  user: UserAccount;
  refreshSignal: number;
  onUserUpdated: (user: UserAccount) => void;
}

/** Manages farmer bookings, group rentals, disputes, nearby equipment, profile updates, and reviews. */
export function useFarmerDashboard({
  user,
  refreshSignal,
  onUserUpdated,
}: UseFarmerDashboardParams) {
  const profile = isFarmerProfile(user.profile) ? user.profile : null;
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [groupBookings, setGroupBookings] = useState<GroupBookingRecord[]>([]);
  const [disputes, setDisputes] = useState<BookingDisputeRecord[]>([]);
  const [nearby, setNearby] = useState<EquipmentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingProfile, setEditingProfile] = useState(false);
  const [district, setDistrict] = useState(profile?.district || "Thanjavur");
  const [town, setTown] = useState(profile?.town || "Orathanadu");
  const [acres, setAcres] = useState(String(profile?.farm_size_acres || 2.5));
  const [crops, setCrops] = useState(profile?.primary_crops || "Paddy");
  const [profileMsg, setProfileMsg] = useState("");

  const [reviewBookingId, setReviewBookingId] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  const [disputeBookingId, setDisputeBookingId] = useState<number | null>(null);
  const [disputeCategory, setDisputeCategory] = useState("Billing or fee mismatch");
  const [disputeDescription, setDisputeDescription] = useState("");

  const [actionError, setActionError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const farmerDistrict = profile?.district || "Thanjavur";

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ bookings: BookingRecord[] }>("/api/bookings"),
      apiFetch<{ equipment: EquipmentItem[] }>(
        `/api/equipment?nearDistrict=${encodeURIComponent(farmerDistrict)}&sort=distance`
      ),
      apiFetch<{ group_bookings: GroupBookingRecord[] }>("/api/group-bookings"),
      apiFetch<{ disputes: BookingDisputeRecord[] }>("/api/disputes"),
    ])
      .then(([bRes, eRes, gRes, dRes]) => {
        if (!active) return;
        setBookings(bRes.bookings);
        setNearby(eRes.equipment.slice(0, 4));
        setGroupBookings(gRes.group_bookings || []);
        setDisputes(dRes.disputes || []);
      })
      .catch((err) => {
        if (active) {
          setActionError(err instanceof Error ? err.message : "Failed to load farmer data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [farmerDistrict, refreshSignal, reloadTick]);

  const reloadFarmerData = () => setReloadTick((t) => t + 1);

  const handleCancelBooking = async (id: number) => {
    setActionError("");
    try {
      await apiFetch(`/api/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Cancelled" }),
      });
      reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel booking.");
    }
  };

  const handleGroupRespond = async (
    groupId: number,
    decision: "Accepted" | "Declined" | "Cancelled"
  ) => {
    setActionError("");
    try {
      await apiFetch(`/api/group-bookings/${groupId}/respond`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update group participation.");
    }
  };

  const handleCancelGroup = async (groupId: number) => {
    setActionError("");
    try {
      await apiFetch(`/api/group-bookings/${groupId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ action: "cancel" }),
      });
      reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel group booking.");
    }
  };

  const handleSubmitDispute = async (e: FormEvent) => {
    e.preventDefault();
    if (!disputeBookingId) return;
    setActionError("");
    try {
      await apiFetch(`/api/bookings/${disputeBookingId}/disputes`, {
        method: "POST",
        body: JSON.stringify({
          category: disputeCategory,
          description: disputeDescription,
        }),
      });
      setDisputeBookingId(null);
      setDisputeDescription("");
      reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not raise booking dispute.");
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    setActionError("");
    try {
      await apiFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          booking_id: reviewBookingId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setReviewBookingId(null);
      setReviewComment("");
      reloadFarmerData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not submit review.");
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setActionError("");
    try {
      const res = await apiFetch<{ user: UserAccount }>("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({
          district,
          town,
          village: town,
          farm_size_acres: Number(acres),
          primary_crops: crops,
        }),
      });
      onUserUpdated(res.user);
      setEditingProfile(false);
      setProfileMsg("Farm profile updated.");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update profile.");
    }
  };

  const upcoming = bookings.filter((b) => b.status === "Pending" || b.status === "Accepted");
  const history = bookings.filter((b) => b.status !== "Pending" && b.status !== "Accepted");

  return {
    profile,
    nearby,
    loading,
    upcoming,
    history,
    groupBookings,
    disputes,
    editingProfile,
    toggleEditingProfile: () => setEditingProfile((prev) => !prev),
    district,
    setDistrict,
    town,
    setTown,
    acres,
    setAcres,
    crops,
    setCrops,
    profileMsg,
    reviewBookingId,
    setReviewBookingId,
    reviewRating,
    setReviewRating,
    reviewComment,
    setReviewComment,
    disputeBookingId,
    setDisputeBookingId,
    disputeCategory,
    setDisputeCategory,
    disputeDescription,
    setDisputeDescription,
    actionError,
    handleCancelBooking,
    handleGroupRespond,
    handleCancelGroup,
    handleSubmitDispute,
    handleSubmitReview,
    handleSaveProfile,
  };
}
