import { ArrowRight } from "lucide-react";

import { formatInr } from "../../lib/formatters.ts";
import type { ActivityPlanBudgetAnalysis, ActivityPlanStep } from "../../types.ts";
import { WeatherContextBanner } from "../equipment/WeatherContextBanner.tsx";

export interface ActivityPlanPayload {
  ai_mode: string;
  district?: string;
  planned_date?: string | null;
  advisory_note: string;
  agronomy_disclaimer?: string;
  estimated_required_budget: number;
  estimated_full_budget: number;
  budget_analysis?: ActivityPlanBudgetAnalysis | null;
  sequence: ActivityPlanStep[];
}

export interface ActivityPlanResultsProps {
  plan: ActivityPlanPayload;
  district: string;
  onSelectEquipment: (id: number) => void;
}

/** Displays generated farming stage plan, budget fit, date availability, alternatives, and disclaimer. */
export function ActivityPlanResults({
  plan,
  district,
  onSelectEquipment,
}: ActivityPlanResultsProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-2">
          <div className="text-xs font-medium text-[#15803D]">Agronomy Guidance</div>
          <p className="text-sm text-slate-800 leading-relaxed">{plan.advisory_note}</p>
          {plan.agronomy_disclaimer && (
            <p className="text-xs text-slate-600 bg-[#F8FAF5] p-2.5 rounded-lg border border-slate-200">
              {plan.agronomy_disclaimer}
            </p>
          )}
        </div>
        <div className="md:border-l border-slate-200 md:pl-6 flex flex-col justify-center space-y-1.5">
          <div className="text-xs text-slate-600">Estimated Required Budget</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D]">
            {formatInr(plan.estimated_required_budget)}
          </div>
          <div className="text-xs text-slate-600 font-mono tabular-nums">
            With optional stages: {formatInr(plan.estimated_full_budget)}
          </div>
          {plan.budget_analysis && (
            <div
              className={`text-xs font-medium px-2.5 py-1.5 rounded-lg mt-1 ${
                plan.budget_analysis.fits_required_budget
                  ? "bg-[#DCFCE7] text-[#14532D]"
                  : "bg-amber-50 text-amber-900 border border-amber-200"
              }`}
            >
              {plan.budget_analysis.status_label}
            </div>
          )}
        </div>
      </div>

      {plan.planned_date && (
        <WeatherContextBanner district={plan.district || district} date={plan.planned_date} />
      )}

      <div className="space-y-4">
        {plan.sequence.map((step) => (
          <div
            key={step.stage}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-600 font-medium">
                  Step {step.stage} · {step.requirement} · Est. {step.estimated_hours} hrs
                </div>
                <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                  {step.equipment_type}
                </h2>
                <p className="text-sm text-slate-600 mt-1">{step.purpose}</p>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-600">Stage Estimate</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatInr(step.estimated_cost)}
                </div>
              </div>
            </div>

            {step.matching_listings.length > 0 && (
              <div className="pt-3 border-t border-slate-200">
                <div className="text-xs font-medium text-slate-600 mb-2">
                  Available Nearby Machines for Step {step.stage}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {step.matching_listings.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#F8FAF5] border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {m.name}
                        </div>
                        <div className="text-xs text-slate-600 font-mono tabular-nums">
                          {m.district} · {m.distance_km} km · ₹{m.price_per_hour}/hr
                          {m.available_on_date === false ? " · Booked on date" : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectEquipment(m.id)}
                        className="px-3 py-1.5 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-md inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        Book
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step.alternatives && step.alternatives.length > 0 && (
              <div className="text-xs text-slate-600 pt-1">
                Backup options:{" "}
                {step.alternatives.map((alt, idx) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onSelectEquipment(alt.id)}
                    className="text-[#15803D] font-medium hover:underline cursor-pointer mr-3"
                  >
                    {idx > 0 ? "" : ""}
                    {alt.name} (₹{alt.price_per_hour}/hr)
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
