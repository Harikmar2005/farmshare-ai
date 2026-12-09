export interface BookingDurationSelectorProps {
  durationType: "hours" | "days";
  durationValue: number;
  onDurationTypeChange: (unit: "hours" | "days") => void;
  onDurationValueChange: (value: number) => void;
}

/** Hourly vs daily unit buttons and numeric duration selector inside the booking form. */
export function BookingDurationSelector({
  durationType,
  durationValue,
  onDurationTypeChange,
  onDurationValueChange,
}: BookingDurationSelectorProps) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <span className="block text-xs font-medium text-slate-700 mb-1">Rental Unit</span>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Rental unit">
          <button
            type="button"
            aria-pressed={durationType === "hours"}
            onClick={() => onDurationTypeChange("hours")}
            className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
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
            className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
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
        <label htmlFor="booking-duration" className="block text-xs font-medium text-slate-700 mb-1">
          Duration ({durationType})
        </label>
        <input
          id="booking-duration"
          type="number"
          min={1}
          max={durationType === "hours" ? 12 : 14}
          value={durationValue}
          onChange={(e) => onDurationValueChange(Math.max(1, Number(e.target.value) || 1))}
          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg font-mono tabular-nums"
        />
      </div>
    </div>
  );
}
