import { ArrowRight, Calendar, MapPin } from "lucide-react";

import { formatInr } from "../../lib/formatters.ts";
import type { AiRecommendationItem } from "../../types.ts";
import { EquipmentVisual } from "../EquipmentVisual.tsx";
import { Button } from "../ui/Button.tsx";
import { EmptyState } from "../ui/EmptyState.tsx";
import type { AiMatcherResultData } from "./useAiMatcher.ts";

const SCORE_FACTORS: Array<{
  key: keyof NonNullable<AiRecommendationItem["score_breakdown"]>;
  label: string;
  max: number;
}> = [
  { key: "activity", label: "Activity", max: 25 },
  { key: "crop", label: "Crop", max: 20 },
  { key: "specs_fit", label: "Farm Fit", max: 15 },
  { key: "distance", label: "Proximity", max: 15 },
  { key: "availability", label: "Available", max: 10 },
  { key: "budget", label: "Budget", max: 10 },
  { key: "condition_rating", label: "Condition", max: 5 },
];

/** Props for AiMatcherResults displaying ranked machinery recommendations and score factors. */
export interface AiMatcherResultsProps {
  loading: boolean;
  result: AiMatcherResultData | null;
  lowBandwidth: boolean;
  onSelectEquipment: (id: number) => void;
}

/** Renders AI Equipment Matcher recommendations, 7-factor score breakdowns, and booking CTA. */
export function AiMatcherResults({
  loading,
  result,
  lowBandwidth,
  onSelectEquipment,
}: AiMatcherResultsProps) {
  if (!result && !loading) {
    return (
      <EmptyState
        title="Enter your farm details to generate match scores"
        description="We evaluate 28+ agricultural tools and machines against your crop, farm size, target date availability, and budget."
      />
    );
  }

  if (!result) return null;

  const confidenceBadge =
    result.confidence_level === "high"
      ? "bg-[#DCFCE7] text-[#14532D]"
      : result.confidence_level === "medium"
        ? "bg-amber-50 text-amber-800 border border-amber-200"
        : "bg-slate-100 text-slate-700";

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-sm text-slate-800">{result.summary}</p>
          <div className="flex items-center gap-2 shrink-0">
            {result.confidence_level && (
              <span
                className={`px-2 py-0.5 rounded text-xs font-semibold capitalize ${confidenceBadge}`}
              >
                {result.confidence_level} confidence
              </span>
            )}
            <span className="text-xs font-mono text-slate-600">
              {result.ai_mode === "gemini" ? "Gemini Agronomy Engine" : "Deterministic Matcher"}
            </span>
          </div>
        </div>
        {result.confidence_reason && (
          <p className="text-xs text-slate-600">{result.confidence_reason}</p>
        )}
        {result.missing_info_warnings && result.missing_info_warnings.length > 0 && (
          <div className="p-2.5 rounded-lg bg-[#F8FAF5] border border-slate-200 text-xs text-slate-700 space-y-0.5">
            <div className="font-semibold text-slate-800">Input Completeness Notes:</div>
            {result.missing_info_warnings.map((w, idx) => (
              <div key={idx}>• {w}</div>
            ))}
          </div>
        )}
      </div>

      {result.cost_comparison && result.cost_comparison.length > 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-800">
            Quick Pickup Cost Comparison (Top Candidates)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            {result.cost_comparison.slice(0, 3).map((item) => (
              <div
                key={item.equipment_id}
                className="p-2.5 rounded-lg bg-[#F8FAF5] border border-slate-200 flex items-center justify-between gap-2"
              >
                <span className="font-medium text-slate-900 truncate">{item.name}</span>
                <span className="font-mono tabular-nums font-bold text-[#14532D] shrink-0">
                  {formatInr(item.total_estimated_inr)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4">
        {result.recommendations.map((rec, idx) => (
          <article
            key={rec.equipment_id}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <EquipmentVisual
                imageUrl={rec.image_url}
                imageKind={rec.image_kind}
                name={rec.name}
                lowBandwidth={lowBandwidth}
                className="w-full h-44 sm:h-full min-h-[160px]"
              />
            </div>
            <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-600">
                      Rank #{idx + 1} · {rec.category_name} · {rec.condition} Condition
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">{rec.name}</h2>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-600">Match Score</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-[#15803D]">
                      {rec.match_score}%
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-700 mt-2 leading-relaxed">{rec.reason}</p>

                {rec.score_breakdown && (
                  <div
                    className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2"
                    aria-label="Explainable match score breakdown"
                  >
                    {SCORE_FACTORS.map((f) => {
                      const val = rec.score_breakdown![f.key];
                      const pct = Math.min(100, Math.round((val / f.max) * 100));
                      return (
                        <div key={f.key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>{f.label}</span>
                            <span className="font-mono tabular-nums font-semibold text-slate-800">
                              {val}/{f.max}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#15803D] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    {rec.distance_km} km ({rec.district})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    {rec.available ? "Available on date" : "Date occupied"}
                  </span>
                  <span className="font-semibold font-mono tabular-nums text-slate-900">
                    Est. {formatInr(rec.estimated_cost)} ({rec.estimated_duration_label})
                  </span>
                </div>

                <Button
                  variant="primary"
                  onClick={() => onSelectEquipment(rec.equipment_id)}
                  className="px-4 whitespace-nowrap"
                >
                  Book Now
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {result.alternatives && result.alternatives.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-800">
            Nearby Backup Alternatives Available on Selected Date
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {result.alternatives.map((alt) => (
              <div
                key={alt.equipment_id}
                className="p-3 rounded-lg bg-[#F8FAF5] border border-slate-200 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{alt.name}</div>
                  <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                    {alt.district} · {alt.distance_km} km · ₹{alt.price_per_hour}/hr
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectEquipment(alt.equipment_id)}
                  className="px-2.5 py-1 bg-[#15803D] text-white text-xs font-semibold rounded shrink-0 cursor-pointer"
                >
                  Inspect
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
