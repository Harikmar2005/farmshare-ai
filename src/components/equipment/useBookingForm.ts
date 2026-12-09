import { type FormEvent, useEffect, useState } from "react";

import { ApiError, apiFetch, isAbortError } from "../../lib/api.ts";
import { formatInr, getTomorrowIso } from "../../lib/formatters.ts";
import type { EquipmentAlternative, UserAccount } from "../../types.ts";
import {
  deriveBookingAvailability,
  estimateBookingTotal,
  extractAlternatives,
} from "./bookingUtils.ts";
import type { EquipmentDetailResponse } from "./types.ts";

interface UseBookingFormParams {
  equipmentId: number | null;
  user: UserAccount | null;
  onOpenAuth: () => void;
  onSelectEquipment?: (id: number) => void;
  onBookingCreated: () => void;
}

/** Manages equipment detail loading, alternatives lookup, booking form validation, and reporting. */
export function useBookingForm({
  equipmentId,
  user,
  onOpenAuth,
  onSelectEquipment,
  onBookingCreated,
}: UseBookingFormParams) {
  const [detail, setDetail] = useState<EquipmentDetailResponse | null>(null);
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(false);

  const [windowStartMs] = useState(() => Date.now());
  const [bookingDate, setBookingDate] = useState(() => getTomorrowIso());
  const [durationType, setDurationType] = useState<"hours" | "days">("hours");
  const [durationValue, setDurationValue] = useState(4);
  const [fulfillment, setFulfillment] = useState<"Pickup" | "Delivery">("Pickup");
  const [deliveryVillage, setDeliveryVillage] = useState("");
  const [intendedUse, setIntendedUse] = useState<string>("Land preparation");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState("");
  const [alternatives, setAlternatives] = useState<EquipmentAlternative[]>([]);
  const [alternativesKey, setAlternativesKey] = useState<string | null>(null);
  const [conflictTriggered, setConflictTriggered] = useState(false);

  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("Pricing or specification discrepancy");
  const [reportDetails, setReportDetails] = useState("");
  const [reportMsg, setReportMsg] = useState("");

  useEffect(() => {
    if (!equipmentId) return;
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<EquipmentDetailResponse>(`/api/equipment/${equipmentId}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setDetailError("");
        setBookingError("");
        setBookingSuccess("");
        setAlternatives([]);
        setConflictTriggered(false);
        setShowReport(false);
        setReportMsg("");
      })
      .catch((err) => {
        if (!cancelled && !isAbortError(err)) {
          setDetail(null);
          setDetailError(err instanceof Error ? err.message : "Could not load equipment details.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [equipmentId]);

  const activeDetail = detail?.equipment.id === equipmentId ? detail : null;
  const {
    equipment,
    unavailableDates,
    isSelectedDateUnavailable,
    shouldShowAlternatives,
    targetAltKey,
    loadingAlternatives,
  } = deriveBookingAvailability({
    activeDetail,
    bookingDate,
    windowStartMs,
    conflictTriggered,
    alternativesKey,
  });

  useEffect(() => {
    if (!equipment || !targetAltKey) return;
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<{ alternatives: EquipmentAlternative[] }>(
      `/api/equipment/${equipment.id}/alternatives?date=${encodeURIComponent(bookingDate)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (cancelled) return;
        setAlternatives(res.alternatives || []);
        setAlternativesKey(targetAltKey);
      })
      .catch((err) => {
        if (!cancelled && !isAbortError(err)) {
          setAlternatives([]);
          setAlternativesKey(targetAltKey);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [equipment, bookingDate, targetAltKey]);

  const estimatedPrice = estimateBookingTotal(equipment, durationType, durationValue);

  const handleDurationTypeChange = (unit: "hours" | "days") => {
    setDurationType(unit);
    setDurationValue(unit === "hours" ? 4 : 1);
  };

  const handleFulfillmentChange = (mode: "Pickup" | "Delivery") => {
    setFulfillment(mode);
    if (mode === "Pickup") setDeliveryVillage("");
  };

  const handleSelectAlternative = (alt: EquipmentAlternative) => {
    if (onSelectEquipment) {
      onSelectEquipment(alt.id);
    } else {
      setBookingDate(alt.next_available_date);
    }
  };

  const validateBookingRequest = (): string | null => {
    if (!user) {
      onOpenAuth();
      return "AUTH_REQUIRED";
    }
    if (user.role !== "farmer" && user.role !== "admin") {
      return "Switch to a Farmer account to submit equipment booking requests.";
    }
    if (fulfillment === "Delivery" && deliveryVillage.trim().length < 2) {
      return "Delivery village is required when Delivery is selected.";
    }
    return null;
  };

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !equipment) return;
    const validationError = validateBookingRequest();
    if (validationError) {
      if (validationError !== "AUTH_REQUIRED") setBookingError(validationError);
      return;
    }
    setSubmitting(true);
    setBookingError("");
    setBookingSuccess("");
    try {
      const res = await apiFetch<{ id: number; total_price: number }>("/api/bookings", {
        method: "POST",
        dedupeKey: `book:${equipment.id}:${bookingDate}:${durationType}:${durationValue}:${fulfillment}`,
        body: JSON.stringify({
          equipment_id: equipment.id,
          booking_date: bookingDate,
          duration_type: durationType,
          duration_value: durationValue,
          fulfillment,
          ...(fulfillment === "Delivery" ? { delivery_village: deliveryVillage.trim() } : {}),
          intended_use: intendedUse,
          notes,
        }),
      });
      setBookingSuccess(
        `Simulated booking #${res.id} sent for ${formatInr(res.total_price)}. Owner will review shortly.`
      );
      setConflictTriggered(false);
      setAlternatives([]);
      onBookingCreated();
      const refreshed = await apiFetch<EquipmentDetailResponse>(`/api/equipment/${equipment.id}`);
      setDetail(refreshed);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictTriggered(true);
        const extracted = extractAlternatives(err.data);
        if (extracted.length > 0) {
          setAlternatives(extracted);
        }
      }
      setBookingError(err instanceof Error ? err.message : "Could not place booking");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!equipment) return;
    if (!user) {
      onOpenAuth();
      return;
    }
    try {
      await apiFetch("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          equipment_id: equipment.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportMsg("Report submitted to platform administrators.");
      setReportDetails("");
      setShowReport(false);
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : "Could not submit report");
    }
  };

  return {
    loading,
    detailError,
    equipment,
    reviews: activeDetail?.reviews ?? [],
    unavailableDates,
    bookingDate,
    setBookingDate,
    isSelectedDateUnavailable,
    durationType,
    handleDurationTypeChange,
    durationValue,
    setDurationValue,
    fulfillment,
    handleFulfillmentChange,
    deliveryVillage,
    setDeliveryVillage,
    intendedUse,
    setIntendedUse,
    notes,
    setNotes,
    estimatedPrice,
    submitting,
    bookingError,
    bookingSuccess,
    shouldShowAlternatives,
    loadingAlternatives,
    alternatives,
    handleSelectAlternative,
    handleBook,
    showReport,
    toggleReport: () => setShowReport((prev) => !prev),
    reportReason,
    setReportReason,
    reportDetails,
    setReportDetails,
    reportMsg,
    handleReportSubmit,
  };
}
