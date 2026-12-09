import { Calendar, CheckCircle2 } from "lucide-react";
import type { FormEvent } from "react";

import { formatInr } from "../../lib/formatters.ts";
import type { EquipmentAlternative, EquipmentItem, UserAccount } from "../../types.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorMessage } from "../ui/ErrorMessage.tsx";
import { AlternativesPanel } from "./AlternativesPanel.tsx";
import { BookingFulfillmentFields } from "./BookingFulfillmentFields.tsx";

/** Props for the right-column booking pricing, schedule, and request form. */
export interface BookingFormProps {
  equipment: EquipmentItem;
  user: UserAccount | null;
  unavailableDates: string[];
  bookingDate: string;
  onBookingDateChange: (date: string) => void;
  isSelectedDateUnavailable: boolean;
  durationType: "hours" | "days";
  onDurationTypeChange: (unit: "hours" | "days") => void;
  durationValue: number;
  onDurationValueChange: (value: number) => void;
  fulfillment: "Pickup" | "Delivery";
  onFulfillmentChange: (mode: "Pickup" | "Delivery") => void;
  deliveryVillage: string;
  onDeliveryVillageChange: (village: string) => void;
  intendedUse: string;
  onIntendedUseChange: (use: string) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  estimatedPrice: number;
  submitting: boolean;
  bookingError: string;
  bookingSuccess: string;
  onSubmit: (e: FormEvent) => Promise<void>;
  shouldShowAlternatives: boolean;
  loadingAlternatives: boolean;
  alternatives: EquipmentAlternative[];
  onSelectAlternative: (alt: EquipmentAlternative) => void;
}

/** Sticky booking panel displaying rates, date picker, fulfillment options, and alternatives. */
export function BookingForm({
  equipment: eq,
  user,
  unavailableDates,
  bookingDate,
  onBookingDateChange,
  isSelectedDateUnavailable,
  durationType,
  onDurationTypeChange,
  durationValue,
  onDurationValueChange,
  fulfillment,
  onFulfillmentChange,
  deliveryVillage,
  onDeliveryVillageChange,
  intendedUse,
  onIntendedUseChange,
  notes,
  onNotesChange,
  estimatedPrice,
  submitting,
  bookingError,
  bookingSuccess,
  onSubmit,
  shouldShowAlternatives,
  loadingAlternatives,
  alternatives,
  onSelectAlternative,
}: BookingFormProps) {
  return (
    <div className="lg:col-span-5">
      <div className="sticky top-20 p-5 rounded-xl border border-slate-200 bg-[#F8FAF5] space-y-4">
        <div className="flex items-baseline justify-between pb-3 border-b border-slate-200">
          <div>
            <div className="text-xs text-slate-600">Hourly Rate</div>
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
              ₹{eq.price_per_hour}
              <span className="text-xs font-normal text-slate-600">/hr</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-600">Full Day Rate</div>
            <div className="text-xl font-bold font-mono tabular-nums text-[#15803D]">
              ₹{eq.price_per_day}
              <span className="text-xs font-normal text-slate-600">/day</span>
            </div>
          </div>
        </div>

        {unavailableDates.length > 0 && (
          <div className="p-3 rounded-lg bg-white border border-slate-200">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
              <Calendar className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>Booked or Blocked Dates</span>
            </div>
            <p className="text-xs font-mono tabular-nums text-slate-700">
              {unavailableDates.join(" · ")}
            </p>
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-3">
          <div>
            <label htmlFor="booking-date" className="block text-xs font-medium text-slate-700 mb-1">
              Select Required Date <span lang="ta">/ தேவைப்படும் தேதி</span>
            </label>
            <input
              id="booking-date"
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              value={bookingDate}
              aria-invalid={isSelectedDateUnavailable || Boolean(bookingError)}
              aria-describedby={
                isSelectedDateUnavailable
                  ? "booking-date-error"
                  : bookingError
                    ? "equipment-booking-error"
                    : undefined
              }
              onChange={(e) => onBookingDateChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
            />
            {isSelectedDateUnavailable && (
              <p id="booking-date-error" role="alert" className="text-xs text-red-700 mt-1">
                This date already has an active reservation or maintenance block.
              </p>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1">
              Rental Unit <span lang="ta">/ வாடகை அலகு</span>
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Rental unit">
              <button
                type="button"
                aria-pressed={durationType === "hours"}
                onClick={() => onDurationTypeChange("hours")}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                  durationType === "hours"
                    ? "bg-[#15803D] text-white border-[#15803D]"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Hourly
              </button>
              <button
                type="button"
                aria-pressed={durationType === "days"}
                onClick={() => onDurationTypeChange("days")}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                  durationType === "days"
                    ? "bg-[#15803D] text-white border-[#15803D]"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Daily
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="booking-duration"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Duration ({durationType}) <span lang="ta">/ கால அளவு</span>
            </label>
            <input
              id="booking-duration"
              type="number"
              min={1}
              max={durationType === "hours" ? 12 : 14}
              value={durationValue}
              onChange={(e) => onDurationValueChange(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>

          <BookingFulfillmentFields
            fulfillment={fulfillment}
            onFulfillmentChange={onFulfillmentChange}
            deliveryVillage={deliveryVillage}
            onDeliveryVillageChange={onDeliveryVillageChange}
            intendedUse={intendedUse}
            onIntendedUseChange={onIntendedUseChange}
            notes={notes}
            onNotesChange={onNotesChange}
          />

          <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700">Estimated Total</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#14532D]">
              {formatInr(estimatedPrice)}
            </span>
          </div>

          <ErrorMessage id="equipment-booking-error" message={bookingError} showIcon />

          {bookingSuccess && (
            <div
              role="status"
              className="p-3 rounded-lg bg-[#DCFCE7] border border-emerald-300 flex items-start gap-2 text-xs text-[#14532D]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{bookingSuccess}</span>
            </div>
          )}

          <Button
            type="submit"
            size="md"
            disabled={submitting || !eq.is_available || isSelectedDateUnavailable}
            className="w-full"
          >
            {submitting
              ? "Sending Request..."
              : user
                ? "Send Booking Request"
                : "Sign In to Book Equipment"}
          </Button>

          <p className="text-[11px] text-slate-600 text-center">
            Simulated Demo Booking — No real payment is processed online.
          </p>
        </form>

        {shouldShowAlternatives && (
          <AlternativesPanel
            bookingDate={bookingDate}
            loading={loadingAlternatives}
            alternatives={alternatives}
            onSelectAlternative={onSelectAlternative}
          />
        )}
      </div>
    </div>
  );
}
