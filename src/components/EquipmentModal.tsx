import { X } from "lucide-react";
import { useRef } from "react";

import { useFocusTrap } from "../lib/useFocusTrap.ts";
import type { UserAccount } from "../types.ts";
import { BookingForm } from "./equipment/BookingForm.tsx";
import { EquipmentDetailsSection } from "./equipment/EquipmentDetailsSection.tsx";
import { useBookingForm } from "./equipment/useBookingForm.ts";
import { ErrorMessage } from "./ui/ErrorMessage.tsx";

/** Props for the equipment inspection, calendar, and simulated booking modal. */
export interface EquipmentModalProps {
  /** Equipment ID currently open in the modal, or null when closed. */
  equipmentId: number | null;
  /** Currently authenticated user account or null if guest. */
  user: UserAccount | null;
  /** When true, hides heavy equipment photography inside the modal. */
  lowBandwidth?: boolean;
  /** Callback invoked to close the modal. */
  onClose: () => void;
  /** Callback to open the authentication modal when guest tries to book. */
  onOpenAuth: () => void;
  /** Callback invoked to switch the modal to a nearby alternative listing. */
  onSelectEquipment?: (id: number) => void;
  /** Callback invoked after a booking is created to refresh dashboards. */
  onBookingCreated: () => void;
}

/** Accessible modal shell displaying machinery details, reviews, and simulated booking form. */
export function EquipmentModal({
  equipmentId,
  user,
  lowBandwidth = false,
  onClose,
  onOpenAuth,
  onSelectEquipment,
  onBookingCreated,
}: EquipmentModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(Boolean(equipmentId), dialogRef, onClose);

  const state = useBookingForm({
    equipmentId,
    user,
    onOpenAuth,
    onSelectEquipment,
    onBookingCreated,
  });

  if (!equipmentId) return null;

  const eq = state.equipment;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-modal-title"
        tabIndex={-1}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-lg focus:outline-none"
      >
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs text-slate-600">
              {eq
                ? `${eq.category_name} · ${eq.district} ${eq.is_demo ? "· Demo Listing" : ""}`
                : "Loading equipment"}
            </p>
            <h2
              id="equipment-modal-title"
              className="text-lg font-semibold text-slate-900 truncate"
            >
              {eq?.name || "Equipment Details"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close equipment details modal"
            className="p-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {state.detailError ? (
          <div className="p-6">
            <ErrorMessage message={state.detailError} />
          </div>
        ) : state.loading || !eq ? (
          <div className="p-8 text-center text-sm text-slate-600">Loading equipment details...</div>
        ) : (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <EquipmentDetailsSection
              equipment={eq}
              reviews={state.reviews}
              lowBandwidth={lowBandwidth}
              showReport={state.showReport}
              onToggleReport={state.toggleReport}
              reportReason={state.reportReason}
              onReportReasonChange={state.setReportReason}
              reportDetails={state.reportDetails}
              onReportDetailsChange={state.setReportDetails}
              reportMessage={state.reportMsg}
              onSubmitReport={state.handleReportSubmit}
            />
            <BookingForm
              equipment={eq}
              user={user}
              unavailableDates={state.unavailableDates}
              bookingDate={state.bookingDate}
              onBookingDateChange={state.setBookingDate}
              isSelectedDateUnavailable={state.isSelectedDateUnavailable}
              durationType={state.durationType}
              onDurationTypeChange={state.handleDurationTypeChange}
              durationValue={state.durationValue}
              onDurationValueChange={state.setDurationValue}
              fulfillment={state.fulfillment}
              onFulfillmentChange={state.handleFulfillmentChange}
              deliveryVillage={state.deliveryVillage}
              onDeliveryVillageChange={state.setDeliveryVillage}
              intendedUse={state.intendedUse}
              onIntendedUseChange={state.setIntendedUse}
              notes={state.notes}
              onNotesChange={state.setNotes}
              estimatedPrice={state.estimatedPrice}
              costAndGroup={{
                breakdown: state.costAndGroup.breakdown,
                includeOperator: state.costAndGroup.includeOperator,
                onIncludeOperatorChange: state.costAndGroup.setIncludeOperator,
                includeFuel: state.costAndGroup.includeFuel,
                onIncludeFuelChange: state.costAndGroup.setIncludeFuel,
                disclosedFee: state.costAndGroup.disclosedFee,
                onDisclosedFeeChange: state.costAndGroup.setDisclosedFee,
                groupEnabled: state.costAndGroup.groupEnabled,
                onGroupEnabledChange: state.costAndGroup.setGroupEnabled,
                minParticipants: state.costAndGroup.minParticipants,
                onMinParticipantsChange: state.costAndGroup.setMinParticipants,
                nearbyFarmers: state.costAndGroup.nearbyFarmers,
                selectedFarmerIds: state.costAndGroup.selectedFarmerIds,
                onToggleFarmerId: state.costAndGroup.toggleFarmerId,
              }}
              submitting={state.submitting}
              bookingError={state.bookingError}
              bookingSuccess={state.bookingSuccess}
              onSubmit={state.handleBook}
              shouldShowAlternatives={state.shouldShowAlternatives}
              loadingAlternatives={state.loadingAlternatives}
              alternatives={state.alternatives}
              onSelectAlternative={state.handleSelectAlternative}
            />
          </div>
        )}
      </div>
    </div>
  );
}
