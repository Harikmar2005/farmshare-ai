import { Sparkles } from "lucide-react";

import { TAMIL_NADU_DISTRICTS } from "../../shared/constants.ts";
import { AiMatcherResults } from "./ai/AiMatcherResults.tsx";
import { useAiMatcher } from "./ai/useAiMatcher.ts";
import { Button } from "./ui/Button.tsx";
import { ErrorMessage } from "./ui/ErrorMessage.tsx";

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

/** AI equipment matching workspace scoring local listings across 7 agronomy factors. */
export function AiMatcherView({
  defaultDistrict = "Thanjavur",
  defaultAcres = 3,
  defaultCrop = "Paddy",
  lowBandwidth = false,
  onSelectEquipment,
}: AiMatcherViewProps) {
  const matcher = useAiMatcher({ defaultDistrict, defaultAcres, defaultCrop });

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
          onSubmit={(e) => void matcher.handleSubmit(e)}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <label htmlFor="ai-crop-type" className="block text-xs font-medium text-slate-700 mb-1">
              Crop Type
            </label>
            <select
              id="ai-crop-type"
              value={matcher.cropType}
              onChange={(e) => matcher.setCropType(e.target.value)}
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
              value={matcher.activity}
              onChange={(e) => matcher.setActivity(e.target.value)}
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
              value={matcher.requiredEquipment}
              onChange={(e) => matcher.setRequiredEquipment(e.target.value)}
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
                value={matcher.farmSizeAcres}
                onChange={(e) => matcher.setFarmSizeAcres(e.target.value)}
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
                value={matcher.budget}
                onChange={(e) => matcher.setBudget(e.target.value)}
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
                value={matcher.district}
                onChange={(e) => matcher.setDistrict(e.target.value)}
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
              <label htmlFor="ai-date" className="block text-xs font-medium text-slate-700 mb-1">
                Required Date
              </label>
              <input
                id="ai-date"
                type="date"
                value={matcher.requiredDate}
                onChange={(e) => matcher.setRequiredDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <Button type="submit" size="md" disabled={matcher.loading} className="w-full gap-2">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {matcher.loading ? "Analyzing Listings..." : "Find Best Equipment Matches"}
          </Button>
        </form>

        <div className="lg:col-span-8 space-y-4" aria-live="polite">
          <ErrorMessage message={matcher.error} className="p-4 rounded-xl text-sm" />
          <AiMatcherResults
            loading={matcher.loading}
            result={matcher.result}
            lowBandwidth={lowBandwidth}
            onSelectEquipment={onSelectEquipment}
          />
        </div>
      </div>
    </section>
  );
}
