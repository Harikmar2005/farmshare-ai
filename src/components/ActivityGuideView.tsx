import { ArrowRight, ClipboardList } from "lucide-react";
import { useState } from "react";

import { TAMIL_NADU_DISTRICTS } from "../../shared/constants.ts";
import { apiFetch } from "../lib/api.ts";
import { formatInr } from "../lib/formatters.ts";
import type { ActivityPlanStep } from "../types.ts";

/** Props for the step-by-step farming activity mechanization planner. */
export interface ActivityGuideViewProps {
  /** Default Tamil Nadu district for matching nearby machinery. */
  defaultDistrict?: string;
  /** Opens the booking modal for an equipment item suggested in a stage. */
  onSelectEquipment: (id: number) => void;
}

const ACTIVITIES = [
  "Paddy field preparation",
  "Paddy transplantation",
  "Sugarcane cultivation",
  "Groundnut sowing",
  "Harvesting",
  "Irrigation",
  "Weed removal",
];
const CROPS = ["Paddy", "Sugarcane", "Groundnut", "Banana", "Coconut", "Turmeric"];

/** Interactive step-by-step agricultural machinery stage planner with rental cost estimation. */
export function ActivityGuideView({
  defaultDistrict = "Thanjavur",
  onSelectEquipment,
}: ActivityGuideViewProps) {
  const [cropType, setCropType] = useState("Paddy");
  const [activity, setActivity] = useState("Paddy field preparation");
  const [farmSizeAcres, setFarmSizeAcres] = useState("3");
  const [district, setDistrict] = useState(defaultDistrict);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<{
    ai_mode: string;
    advisory_note: string;
    estimated_required_budget: number;
    estimated_full_budget: number;
    sequence: ActivityPlanStep[];
  } | null>(null);

  const fetchPlan = async (chosenActivity?: string) => {
    const active = chosenActivity || activity;
    if (chosenActivity) setActivity(chosenActivity);
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const payload = {
        cropType,
        activity: active,
        farmSizeAcres: Number(farmSizeAcres) || 2,
        district,
      };
      const res = await apiFetch<{
        ai_mode: string;
        advisory_note: string;
        estimated_required_budget: number;
        estimated_full_budget: number;
        sequence: ActivityPlanStep[];
      }>("/api/ai/activity-plan", {
        method: "POST",
        dedupeKey: `activity-plan:${JSON.stringify(payload)}`,
        body: JSON.stringify(payload),
      });
      setPlan(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate activity plan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#15803D]">Farming Activity Assistant</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 text-balance">
          What Equipment Do I Need?
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          Select a farming stage to get the recommended machinery sequence, required versus optional
          implements, estimated rental budget, and nearby equipment to book.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div role="group" aria-label="Farming stages" className="flex flex-wrap gap-2">
          {ACTIVITIES.map((act) => (
            <button
              key={act}
              type="button"
              aria-pressed={activity === act}
              onClick={() => void fetchPlan(act)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activity === act
                  ? "bg-[#15803D] text-white"
                  : "bg-[#F8FAF5] text-slate-700 border border-slate-200 hover:border-[#15803D]"
              }`}
            >
              {act}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200">
          <div>
            <label htmlFor="guide-crop" className="block text-xs font-medium text-slate-700 mb-1">
              Crop
            </label>
            <select
              id="guide-crop"
              value={cropType}
              onChange={(e) => setCropType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {CROPS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="guide-acres" className="block text-xs font-medium text-slate-700 mb-1">
              Farm Size (Acres)
            </label>
            <input
              id="guide-acres"
              type="number"
              step="0.5"
              min="0.5"
              value={farmSizeAcres}
              onChange={(e) => setFarmSizeAcres(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="guide-district"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              District
            </label>
            <select
              id="guide-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchPlan()}
              className="w-full py-2 px-4 bg-[#15803D] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              {loading ? "Planning..." : "Generate Equipment Plan"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700"
        >
          {error}
        </div>
      )}

      <div aria-live="polite">
        {plan && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2">
                <div className="text-xs font-medium text-[#15803D]">Agronomy Guidance</div>
                <p className="text-sm text-slate-800 mt-1 leading-relaxed">{plan.advisory_note}</p>
              </div>
              <div className="md:border-l border-slate-200 md:pl-6 flex flex-col justify-center">
                <div className="text-xs text-slate-600">Estimated Required Budget</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#14532D] mt-0.5">
                  {formatInr(plan.estimated_required_budget)}
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                  With optional stages: {formatInr(plan.estimated_full_budget)}
                </div>
              </div>
            </div>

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
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
