import { CloudRain, CloudSun } from "lucide-react";
import { useEffect, useState } from "react";

import { apiFetch, isAbortError } from "../../lib/api.ts";
import type { WeatherForecastAdvisory } from "../../types.ts";

/** Props for WeatherContextBanner displaying non-blocking daily weather guidance. */
export interface WeatherContextBannerProps {
  district: string;
  date: string;
}

/**
 * Fetches server-proxied weather context for the selected Tamil Nadu district and date.
 * Never blocks bookings if forecast data is disabled or unavailable.
 */
export function WeatherContextBanner({ district, date }: WeatherContextBannerProps) {
  const [advisory, setAdvisory] = useState<WeatherForecastAdvisory | null>(null);

  useEffect(() => {
    if (!district || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let cancelled = false;
    const controller = new AbortController();

    apiFetch<WeatherForecastAdvisory>(
      `/api/weather?district=${encodeURIComponent(district)}&date=${encodeURIComponent(date)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!cancelled) setAdvisory(res);
      })
      .catch((err) => {
        if (!cancelled && !isAbortError(err)) {
          setAdvisory(null);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [district, date]);

  if (!advisory || !advisory.district) return null;
  const warnings = Array.isArray(advisory.warnings) ? advisory.warnings : [];

  return (
    <div
      role="status"
      aria-label="Field weather advisory"
      className={`p-3 rounded-lg border text-xs space-y-1 ${
        advisory.available && warnings.length > 0
          ? "bg-amber-50 border-amber-200 text-amber-950"
          : "bg-white border-slate-200 text-slate-700"
      }`}
    >
      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
        {warnings.length > 0 ? (
          <CloudRain className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
        ) : (
          <CloudSun className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
        )}
        <span>
          Field Weather ({advisory.district} · {advisory.date})
        </span>
      </div>
      <p className="leading-relaxed">{advisory.summary}</p>
      {warnings.map((w, idx) => (
        <p key={idx} className="text-[11px] font-medium text-amber-900">
          Advisory: {w}
        </p>
      ))}
      <p className="text-[11px] text-slate-600">{advisory.advisory_note}</p>
    </div>
  );
}
