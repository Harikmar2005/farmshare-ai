import type { EquipmentReview } from "./types.ts";

/** Props for the farmer reviews list inside the equipment detail modal. */
export interface ReviewsListProps {
  /** Reviews attached to the active equipment listing. */
  reviews: EquipmentReview[];
}

/** Displays submitted farmer ratings and comments for an equipment listing. */
export function ReviewsList({ reviews }: ReviewsListProps) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-900 mb-2">
        Farmer Reviews ({reviews.length})
      </h3>
      {reviews.length === 0 ? (
        <p className="text-xs text-slate-600">No farmer reviews submitted yet.</p>
      ) : (
        <div className="space-y-2">
          {reviews.map((rev) => (
            <div key={rev.id} className="p-3 rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">{rev.farmer_name}</span>
                <span className="font-mono tabular-nums text-amber-700">{rev.rating}/5 Stars</span>
              </div>
              <p className="text-xs text-slate-700 mt-1">{rev.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
