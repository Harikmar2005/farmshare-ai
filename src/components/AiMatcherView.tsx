import { useState } from "react";
import { Sparkles, MapPin, Calendar, ArrowRight } from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type { AiRecommendationItem } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";

/** Props for the AI agronomy equipment matcher view. */
export interface AiMatcherViewProps {
  /** Default district preselected from farmer profile. */
  defaultDistrict?: string;
  /** Default farm size in acres prefilled in the matcher form. */
  defaultAcres?: number;
  /** Default crop preselected from farmer profile. */
  defaultCrop?: string;
  /** Whether low-bandwidth icon preview mode is enabled. */
  lowBandwidth?: boolean;
  /** Opens the booking modal for a recommended equipment item. */
  onSelectEquipment: (id: number) => void;
}

const CROPS = [
  "Paddy",
  "Sugarcane",
  "Groundnut",
  "Banana",
  "Coconut",
  "Turmeric",
  "Maize",
  "Vegetables",
];
const ACTIVITIES = [
  "Paddy field preparation",
  "Paddy transplantation",
  "Sugarcane cultivation",
  "Groundnut sowing",
  "Harvesting",
  "Irrigation",
  "Weed removal",
  "Crop spraying",
  "Produce transport",
];
const DISTRICTS = ["Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];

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

export function AiMatcherView({
  defaultDistrict = "Thanjavur",
  defaultAcres = 3,
  defaultCrop = "Paddy",
  lowBandwidth = false,
  onSelectEquipment,
}: AiMatcherViewProps) {
  const [cropType, setCropType] = useState(defaultCrop);
  const [activity, setActivity] = useState("Paddy field preparation");
  const [requiredEquipment, setRequiredEquipment] = useState("");
  const [farmSizeAcres, setFarmSizeAcres] = useState(String(defaultAcres));
  const [district, setDistrict] = useState(defaultDistrict);
  const [requiredDate, setRequiredDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [budget, setBudget] = useState("4500");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    ai_mode: "gemini" | "fallback";
    summary: string;
    recommendations: AiRecommendationItem[];
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const payload = {
        cropType,
        activity,
        requiredEquipment: requiredEquipment.trim() || undefined,
        farmSizeAcres: Number(farmSizeAcres) || 2,
        district,
        requiredDate,
        budget: budget ? Number(budget) : undefined,
      };
      const data = await apiFetch<{
        ai_mode: "gemini" | "fallback";
        summary: string;
        recommendations: AiRecommendationItem[];
      }>("/api/ai/match", {
        method: "POST",
        dedupeKey: `ai-match:${JSON.stringify(payload)}`,
        body: JSON.stringify(payload),
      });
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI matching service is temporarily unavailable. Please try again shortly."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#15803D]">AI Equipment Matching Engine</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 text-balance">
          Match the right local machinery to your crop, acreage, and budget
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          Recommendations are scored transparently across 7 agronomy and logistics factors using
          verified local listings.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <label htmlFor="ai-crop-type" className="block text-xs font-medium text-slate-700 mb-1">
              Crop Type
            </label>
            <select
              id="ai-crop-type"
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
            <label htmlFor="ai-activity" className="block text-xs font-medium text-slate-700 mb-1">
              Farming Activity
            </label>
            <select
              id="ai-activity"
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {ACTIVITIES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ai-keyword" className="block text-xs font-medium text-slate-700 mb-1">
              Preferred Equipment (Optional)
            </label>
            <input
              id="ai-keyword"
              type="text"
              value={requiredEquipment}
              onChange={(e) => setRequiredEquipment(e.target.value)}
              placeholder="e.g., Rotavator, Drone, Combine"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ai-acres" className="block text-xs font-medium text-slate-700 mb-1">
                Farm Size (Acres)
              </label>
              <input
                id="ai-acres"
                type="number"
                step="0.5"
                min="0.5"
                value={farmSizeAcres}
                onChange={(e) => setFarmSizeAcres(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ai-budget" className="block text-xs font-medium text-slate-700 mb-1">
                Max Budget (₹)
              </label>
              <input
                id="ai-budget"
                type="number"
                step="100"
                min="300"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ai-district"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                District
              </label>
              <select
                id="ai-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ai-date" className="block text-xs font-medium text-slate-700 mb-1">
                Required Date
              </label>
              <input
                id="ai-date"
                type="date"
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading ? "Analyzing Listings..." : "Find Best Equipment Matches"}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4" aria-live="polite">
          {error && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {!result && !loading && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                Enter your farm details to generate match scores
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                We evaluate 28+ agricultural tools and machines against your crop, farm size, target
                date availability, and budget.
              </p>
            </div>
          )}

          {result && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm text-slate-800">{result.summary}</p>
                <span className="text-xs font-mono text-slate-600 shrink-0">
                  {result.ai_mode === "gemini" ? "Gemini Agronomy Engine" : "Deterministic Matcher"}
                </span>
              </div>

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
                            <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                              {rec.name}
                            </h2>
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
                            Est. ₹{rec.estimated_cost.toLocaleString("en-IN")} (
                            {rec.estimated_duration_label})
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectEquipment(rec.equipment_id)}
                          className="px-4 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          Book Now
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
