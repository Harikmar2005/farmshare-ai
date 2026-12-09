import { Flag, MapPin, ShieldCheck, Star } from "lucide-react";
import type { FormEvent } from "react";

import type { EquipmentItem } from "../../types.ts";
import { EquipmentVisual } from "../EquipmentVisual.tsx";
import { Button } from "../ui/Button.tsx";
import { ReviewsList } from "./ReviewsList.tsx";
import type { EquipmentReview } from "./types.ts";

/** Props for the left-column equipment details, specs, reviews, and report form. */
export interface EquipmentDetailsSectionProps {
  equipment: EquipmentItem;
  reviews: EquipmentReview[];
  lowBandwidth: boolean;
  showReport: boolean;
  onToggleReport: () => void;
  reportReason: string;
  onReportReasonChange: (reason: string) => void;
  reportDetails: string;
  onReportDetailsChange: (details: string) => void;
  reportMessage: string;
  onSubmitReport: (e: FormEvent) => Promise<void>;
}

/** Renders equipment imagery, description, specs, reviews, and listing issue reporting. */
export function EquipmentDetailsSection({
  equipment: eq,
  reviews,
  lowBandwidth,
  showReport,
  onToggleReport,
  reportReason,
  onReportReasonChange,
  reportDetails,
  onReportDetailsChange,
  reportMessage,
  onSubmitReport,
}: EquipmentDetailsSectionProps) {
  return (
    <div className="lg:col-span-7 space-y-5">
      <div className="rounded-xl overflow-hidden border border-slate-200">
        <EquipmentVisual
          imageUrl={eq.image_url}
          imageKind={eq.image_kind}
          name={eq.name}
          categorySlug={eq.category_slug}
          lowBandwidth={lowBandwidth}
          className={lowBandwidth ? "w-full h-40" : "w-full h-64"}
        />
      </div>

      <div>
        <p lang="ta" className="text-sm font-medium text-[#15803D]">
          {eq.tamil_name}
        </p>
        <p className="mt-2 text-sm text-slate-700 leading-relaxed">{eq.description}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 py-3 border-y border-slate-200">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
          {eq.village}, {eq.town}, {eq.district}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
          <span className="tabular-nums font-medium">{eq.rating_avg.toFixed(1)}</span> (
          {eq.total_reviews} reviews)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
          {eq.business_name} ({eq.verification_status})
          {eq.doc_verification_status === "verified" ? " · Machine Docs Verified" : ""}
        </span>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 mb-2">Technical Specifications</h3>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(eq.specifications || {}).map(([key, val]) => (
            <div key={key} className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
              <div className="text-xs text-slate-600">{key}</div>
              <div className="text-xs font-semibold text-slate-900 mt-0.5">{val}</div>
            </div>
          ))}
          <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
            <div className="text-xs text-slate-600">Condition</div>
            <div className="text-xs font-semibold text-slate-900 mt-0.5">{eq.condition}</div>
          </div>
          <div className="p-2.5 bg-[#F8FAF5] rounded-lg border border-slate-200">
            <div className="text-xs text-slate-600">Suitable Crops</div>
            <div className="text-xs font-semibold text-slate-900 mt-0.5">
              {eq.suitable_crops.join(", ")}
            </div>
          </div>
        </div>
      </div>

      <ReviewsList reviews={reviews} />

      <div className="pt-2">
        <button
          type="button"
          aria-expanded={showReport}
          aria-controls="equipment-report-form"
          onClick={onToggleReport}
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-red-700 cursor-pointer"
        >
          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          Report an issue with this listing
        </button>
        {reportMessage && (
          <p role="status" className="text-xs text-[#15803D] mt-1">
            {reportMessage}
          </p>
        )}
        {showReport && (
          <form
            id="equipment-report-form"
            onSubmit={(e) => void onSubmitReport(e)}
            className="mt-3 p-3 border border-slate-200 rounded-lg space-y-2"
          >
            <label htmlFor="report-reason" className="block text-xs font-medium text-slate-700">
              Issue Reason
            </label>
            <input
              id="report-reason"
              type="text"
              value={reportReason}
              onChange={(e) => onReportReasonChange(e.target.value)}
              required
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
            <label htmlFor="report-details" className="block text-xs font-medium text-slate-700">
              Details
            </label>
            <textarea
              id="report-details"
              rows={2}
              value={reportDetails}
              onChange={(e) => onReportDetailsChange(e.target.value)}
              placeholder="Describe the discrepancy..."
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
            <Button
              type="submit"
              variant="secondary"
              size="xs"
              className="bg-slate-900 hover:bg-slate-800 text-white border-transparent"
            >
              Submit Report
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
