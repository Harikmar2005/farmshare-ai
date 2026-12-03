import { useState } from "react";
import { Sparkles, MapPin, Calendar, ArrowRight } from "lucide-react";
import { apiFetch } from "../lib/api.ts";
import type { AiRecommendationItem } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";

interface AiMatcherViewProps {
  defaultDistrict?: string;
  defaultAcres?: number;
  defaultCrop?: string;
  onSelectEquipment: (id: number) => void;
}

const CROPS = ["Paddy", "Sugarcane", "Groundnut", "Banana", "Coconut", "Turmeric", "Maize", "Vegetables"];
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

export function AiMatcherView({
  defaultDistrict = "Thanjavur",
  defaultAcres = 3,
  defaultCrop = "Paddy",
  onSelectEquipment,
}: AiMatcherViewProps) {
  const [cropType, setCropType] = useState(defaultCrop);
  const [activity, setActivity] = useState("Paddy field preparation");
  const [requiredEquipment, setRequiredEquipment] = useState("");
  const [farmSizeAcres, setFarmSizeAcres] = useState(String(defaultAcres));
  const [district, setDistrict] = useState(defaultDistrict);
  const [requiredDate, setRequiredDate] = useState(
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
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{
        ai_mode: "gemini" | "fallback";
        summary: string;
        recommendations: AiRecommendationItem[];
      }>("/api/ai/match", {
        method: "POST",
        body: JSON.stringify({
          cropType,
          activity,
          requiredEquipment: requiredEquipment.trim() || undefined,
          farmSizeAcres: Number(farmSizeAcres) || 2,
          district,
          requiredDate,
          budget: budget ? Number(budget) : undefined,
        }),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run matching engine");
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
          Recommendations are scored across crop fit, task compatibility, distance, availability on your chosen date, and rental cost using verified local listings.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Crop Type</label>
            <select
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Farming Activity
            </label>
            <select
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Preferred Equipment (Optional)
            </label>
            <input
              type="text"
              value={requiredEquipment}
              onChange={(e) => setRequiredEquipment(e.target.value)}
              placeholder="e.g., Rotavator, Drone, Combine"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Farm Size (Acres)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={farmSizeAcres}
                onChange={(e) => setFarmSizeAcres(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Budget (₹)
              </label>
              <input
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
              <label className="block text-xs font-medium text-slate-700 mb-1">District</label>
              <select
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
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Required Date
              </label>
              <input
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
            className="w-full py-2.5 px-4 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? "Analyzing Listings..." : "Find Best Equipment Matches"}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {!result && !loading && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <h3 className="text-base font-semibold text-slate-900">
                Enter your farm details to generate match scores
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                We evaluate 28+ agricultural tools and machines against your crop, farm size, target date availability, and budget.
              </p>
            </div>
          )}

          {result && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm text-slate-800">{result.summary}</p>
                <span className="text-xs font-mono text-slate-500 shrink-0">
                  {result.ai_mode === "gemini" ? "Gemini Agronomy Engine" : "Deterministic Matcher"}
                </span>
              </div>

              <div className="space-y-4">
                {result.recommendations.map((rec, idx) => (
                  <div
                    key={rec.equipment_id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-4">
                      <EquipmentVisual
                        imageUrl={rec.image_url}
                        imageKind={rec.image_kind}
                        name={rec.name}
                        className="w-full h-44 sm:h-full min-h-[160px]"
                      />
                    </div>
                    <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="text-xs text-slate-500">
                              Rank #{idx + 1} · {rec.category_name} · {rec.condition} Condition
                            </div>
                            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                              {rec.name}
                            </h3>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs text-slate-500">Match Score</div>
                            <div className="text-xl font-bold font-mono tabular-nums text-[#15803D]">
                              {rec.match_score}%
                            </div>
                          </div>
                        </div>

                        <p className="text-sm text-slate-700 mt-2 leading-relaxed">{rec.reason}</p>
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <MapPin className="w-3.5 h-3.5 text-[#15803D]" />
                            {rec.distance_km} km ({rec.district})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-[#15803D]" />
                            {rec.available ? "Available on date" : "Date occupied"}
                          </span>
                          <span className="font-semibold font-mono tabular-nums text-slate-900">
                            Est. ₹{rec.estimated_cost.toLocaleString("en-IN")} ({rec.estimated_duration_label})
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectEquipment(rec.equipment_id)}
                          className="px-4 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          Book Now
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
