import type { EquipmentAlternative } from "../../types.ts";

/** Props for the bilingual nearby alternatives panel shown when dates are occupied. */
export interface AlternativesPanelProps {
  bookingDate: string;
  loading: boolean;
  alternatives: EquipmentAlternative[];
  onSelectAlternative: (alt: EquipmentAlternative) => void;
}

/** Accessible live region showing nearby same-category alternatives on unavailable dates. */
export function AlternativesPanel({
  bookingDate,
  loading,
  alternatives,
  onSelectAlternative,
}: AlternativesPanelProps) {
  return (
    <section
      aria-live="polite"
      aria-labelledby="nearby-alternatives-heading"
      className="p-3.5 rounded-lg bg-white border border-amber-300 space-y-2.5"
    >
      <div>
        <h3 id="nearby-alternatives-heading" className="text-xs font-semibold text-slate-900">
          Similar equipment nearby{" "}
          <span lang="ta" className="text-[#15803D]">
            / அருகிலுள்ள ஒத்த இயந்திரங்கள்
          </span>
        </h3>
        <p className="text-[11px] text-slate-600 mt-0.5">
          Available on {bookingDate} <span lang="ta">/ {bookingDate} அன்று கிடைக்கும்</span>
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-slate-600">
          Checking nearby alternatives... <span lang="ta">/ தேடுகிறது...</span>
        </p>
      ) : alternatives.length === 0 ? (
        <p className="text-xs text-slate-600">
          No nearby same-category alternatives are free on {bookingDate}.{" "}
          <span lang="ta">வேறு தேதியைத் தேர்ந்தெடுக்கவும்.</span>
        </p>
      ) : (
        <ul className="space-y-2">
          {alternatives.map((alt) => (
            <li key={alt.id}>
              <button
                type="button"
                onClick={() => onSelectAlternative(alt)}
                className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:border-[#15803D] hover:bg-[#F8FAF5] focus-visible:outline-2 focus-visible:outline-[#14532D] transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">{alt.name}</div>
                    <div lang="ta" className="text-[11px] text-[#15803D] truncate">
                      {alt.tamil_name}
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#14532D] shrink-0">
                    ₹{alt.price_per_hour}/hr
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {alt.distance_km} km · {alt.condition} · ₹{alt.price_per_day}/day
                </div>
                <div className="text-[11px] text-slate-700">
                  Next free <span lang="ta">/ அடுத்த கிடைக்கும் தேதி</span>:{" "}
                  <span className="font-mono tabular-nums font-medium">
                    {alt.next_available_date}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
