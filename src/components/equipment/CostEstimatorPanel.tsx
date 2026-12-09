import { Calculator, Scale } from "lucide-react";
import { useState } from "react";

import { compareEquipmentCosts } from "../../../shared/costEstimator.ts";
import { formatInr } from "../../lib/formatters.ts";
import type { EquipmentAlternative, EquipmentItem, RentalCostBreakdown } from "../../types.ts";

/** Props for CostEstimatorPanel rendering itemized estimates and side-by-side machine comparison. */
export interface CostEstimatorPanelProps {
  equipment: EquipmentItem;
  breakdown: RentalCostBreakdown;
  durationType: "hours" | "days";
  durationValue: number;
  fulfillment: "Pickup" | "Delivery";
  includeOperator: boolean;
  onIncludeOperatorChange: (val: boolean) => void;
  includeFuel: boolean;
  onIncludeFuelChange: (val: boolean) => void;
  disclosedFee: number;
  onDisclosedFeeChange: (val: number) => void;
  alternatives: EquipmentAlternative[];
}

/**
 * Interactive cost transparency estimator and side-by-side machine comparator.
 */
export function CostEstimatorPanel({
  equipment,
  breakdown,
  durationType,
  durationValue,
  fulfillment,
  includeOperator,
  onIncludeOperatorChange,
  includeFuel,
  onIncludeFuelChange,
  disclosedFee,
  onDisclosedFeeChange,
  alternatives,
}: CostEstimatorPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [compareId, setCompareId] = useState<string>("");

  const compareCandidate = alternatives.find((a) => String(a.id) === compareId) || null;
  const comparisonRows = compareCandidate
    ? compareEquipmentCosts(
        [
          {
            id: equipment.id,
            name: equipment.name,
            district: equipment.district,
            price_per_hour: equipment.price_per_hour,
            price_per_day: equipment.price_per_day,
            category_slug: equipment.category_slug,
            distance_km: equipment.distance_km ?? 8,
          },
          {
            id: compareCandidate.id,
            name: compareCandidate.name,
            district: compareCandidate.district,
            price_per_hour: compareCandidate.price_per_hour,
            price_per_day: compareCandidate.price_per_day,
            category_slug: equipment.category_slug,
            distance_km: compareCandidate.distance_km,
          },
        ],
        {
          duration_type: durationType,
          duration_value: durationValue,
          fulfillment,
          include_operator: includeOperator,
          include_fuel: includeFuel,
          disclosed_additional_fee_inr: disclosedFee,
        }
      )
    : [];

  return (
    <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <Calculator className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
          <span>Cost Breakdown & Options</span>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
        >
          {expanded ? "Hide details" : "Customize & compare"}
        </button>
      </div>

      <div className="space-y-1">
        {breakdown.line_items.map((item) => (
          <div key={item.key} className="flex items-start justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="text-slate-700">{item.label}</span>{" "}
              <span className="text-[11px] text-slate-500">({item.basis})</span>
            </div>
            <span className="font-mono tabular-nums font-medium text-slate-900 shrink-0">
              {formatInr(item.amount_inr)}
            </span>
          </div>
        ))}
      </div>

      {breakdown.multi_day_savings_inr > 0 && (
        <p className="text-[11px] text-[#14532D] bg-[#DCFCE7] px-2 py-1 rounded">
          Daily-rate discount saves {formatInr(breakdown.multi_day_savings_inr)} vs hourly pricing.
        </p>
      )}

      {expanded && (
        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
            <span>Include skilled operator estimate</span>
            <input
              type="checkbox"
              checked={includeOperator}
              onChange={(e) => onIncludeOperatorChange(e.target.checked)}
              className="rounded border-slate-300 text-[#15803D]"
            />
          </label>

          {breakdown.fuel_applicable && (
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer">
              <span>Include diesel fuel estimate</span>
              <input
                type="checkbox"
                checked={includeFuel}
                onChange={(e) => onIncludeFuelChange(e.target.checked)}
                className="rounded border-slate-300 text-[#15803D]"
              />
            </label>
          )}

          <div>
            <label htmlFor="disclosed-fee-input" className="block text-[11px] text-slate-600 mb-1">
              Optional Attachment / Prep Fee (₹, max 5000)
            </label>
            <input
              id="disclosed-fee-input"
              type="number"
              min={0}
              max={5000}
              value={disclosedFee}
              onChange={(e) =>
                onDisclosedFeeChange(Math.max(0, Math.min(5000, Number(e.target.value) || 0)))
              }
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md font-mono tabular-nums"
            />
          </div>

          {alternatives.length > 0 && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label
                htmlFor="compare-machine-select"
                className="flex items-center gap-1 text-[11px] font-medium text-slate-700"
              >
                <Scale className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                Compare side-by-side with nearby alternative
              </label>
              <select
                id="compare-machine-select"
                value={compareId}
                onChange={(e) => setCompareId(e.target.value)}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="">Select machine to compare...</option>
                {alternatives.map((alt) => (
                  <option key={alt.id} value={alt.id}>
                    {alt.name} ({alt.district} · ₹{alt.price_per_hour}/hr)
                  </option>
                ))}
              </select>
              {comparisonRows.length === 2 && (
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {comparisonRows.map((row) => (
                    <div
                      key={row.id}
                      className="p-2 rounded bg-[#F8FAF5] border border-slate-200 space-y-0.5"
                    >
                      <div className="font-semibold text-slate-900 truncate">{row.name}</div>
                      <div className="font-mono tabular-nums text-[#14532D] font-bold">
                        {formatInr(row.breakdown.total_estimated_inr)}
                      </div>
                      <div className="text-slate-600">{row.distance_km} km away</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
