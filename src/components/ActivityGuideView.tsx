import { ClipboardList } from "lucide-react";
import { useState } from "react";

import { TAMIL_NADU_DISTRICTS } from "../../shared/constants.ts";
import { apiFetch } from "../lib/api.ts";
import { getTomorrowIso } from "../lib/formatters.ts";
import { type ActivityPlanPayload, ActivityPlanResults } from "./activity/ActivityPlanResults.tsx";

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
  const [plannedDate, setPlannedDate] = useState(() => getTomorrowIso());
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<ActivityPlanPayload | null>(null);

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
        plannedDate: plannedDate || undefined,
        budget: budget ? Number(budget) : undefined,
      };
      const res = await apiFetch<ActivityPlanPayload>("/api/ai/activity-plan", {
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

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-200">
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
          <div>
            <label htmlFor="guide-date" className="block text-xs font-medium text-slate-700 mb-1">
              Planned Date
            </label>
            <input
              id="guide-date"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={plannedDate}
              onChange={(e) => setPlannedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="guide-budget" className="block text-xs font-medium text-slate-700 mb-1">
              Budget Limit (₹)
            </label>
            <input
              id="guide-budget"
              type="number"
              min="0"
              placeholder="Optional"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
            />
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
          <ActivityPlanResults
            plan={plan}
            district={district}
            onSelectEquipment={onSelectEquipment}
          />
        )}
      </div>
    </section>
  );
}
