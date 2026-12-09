import { Calendar, FileCheck2, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";

import { getTomorrowIso } from "../../lib/formatters.ts";
import type { EquipmentItem } from "../../types.ts";
import { StatusPill } from "../ui/StatusPill.tsx";

/** Props for the owner equipment fleet management table. */
export interface OwnerFleetTableProps {
  /** Owner equipment listings with joined category names. */
  listings: Array<EquipmentItem & { category_name: string }>;
  /** Callback to toggle availability of a listing. */
  onToggleAvailable: (item: EquipmentItem) => void;
  /** Callback to delete an owner's listing. */
  onDelete: (id: number) => void;
  /** Callback to block a specific calendar date on a listing. */
  onBlockDate: (equipmentId: number, date: string) => Promise<void>;
  /** Callback to submit RC / registration doc reference for admin verification. */
  onSubmitDocRef: (equipmentId: number, docReference: string) => Promise<void>;
}

/**
 * Displays the owner's equipment fleet table with availability toggle, date blocking, doc verification, and removal.
 */
export function OwnerFleetTable({
  listings,
  onToggleAvailable,
  onDelete,
  onBlockDate,
  onSubmitDocRef,
}: OwnerFleetTableProps) {
  const [blockEquipId, setBlockEquipId] = useState<number | null>(null);
  const [blockDate, setBlockDate] = useState(() => getTomorrowIso());
  const [docEquipId, setDocEquipId] = useState<number | null>(null);
  const [docRef, setDocRef] = useState("");

  const handleSubmitBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!blockEquipId) return;
    await onBlockDate(blockEquipId, blockDate);
    setBlockEquipId(null);
  };

  const handleSubmitDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!docEquipId || docRef.trim().length < 4) return;
    await onSubmitDocRef(docEquipId, docRef.trim());
    setDocEquipId(null);
    setDocRef("");
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <h2 className="text-base font-semibold text-slate-900">
        Your Machinery Fleet ({listings.length})
      </h2>

      {blockEquipId && (
        <form
          id="owner-block-date-form"
          onSubmit={(e) => void handleSubmitBlock(e)}
          className="p-3 bg-[#F8FAF5] border border-slate-200 rounded-lg flex flex-wrap items-center gap-3"
        >
          <label htmlFor="owner-block-date" className="text-xs font-medium text-slate-700">
            Block date for Equipment #{blockEquipId}:
          </label>
          <input
            id="owner-block-date"
            type="date"
            value={blockDate}
            onChange={(e) => setBlockDate(e.target.value)}
            className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
          />
          <button
            type="submit"
            className="px-3 py-1 bg-[#15803D] text-white text-xs font-semibold rounded cursor-pointer"
          >
            Confirm Block
          </button>
          <button
            type="button"
            onClick={() => setBlockEquipId(null)}
            className="text-xs text-slate-600 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {docEquipId && (
        <form
          id="owner-doc-verify-form"
          onSubmit={(e) => void handleSubmitDoc(e)}
          className="p-3 bg-[#F8FAF5] border border-slate-200 rounded-lg flex flex-wrap items-center gap-3"
        >
          <label htmlFor="owner-doc-ref-input" className="text-xs font-medium text-slate-700">
            RC / Invoice Ref for Equipment #{docEquipId}:
          </label>
          <input
            id="owner-doc-ref-input"
            type="text"
            required
            minLength={4}
            placeholder="e.g., TN-49-AG-4412"
            value={docRef}
            onChange={(e) => setDocRef(e.target.value)}
            className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white font-mono"
          />
          <button
            type="submit"
            className="px-3 py-1 bg-[#15803D] text-white text-xs font-semibold rounded cursor-pointer"
          >
            Submit for Review
          </button>
          <button
            type="button"
            onClick={() => setDocEquipId(null)}
            className="text-xs text-slate-600 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="overflow-x-auto">
        {listings.length === 0 ? (
          <p className="text-xs text-slate-600 py-3">
            No machinery listed yet. Click &ldquo;Add New Equipment&rdquo; above to publish
            tractors, pumps, sprayers, harvesters, or hand tools for nearby farmers.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Equipment</th>
                <th className="py-2.5 pr-4 font-medium">District</th>
                <th className="py-2.5 pr-4 font-medium text-right">Hourly / Daily</th>
                <th className="py-2.5 pr-4 font-medium">Docs</th>
                <th className="py-2.5 pr-4 font-medium">Availability</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listings.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAF5]">
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="text-slate-600">{item.category_name}</div>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{item.district}</td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-900">
                    ₹{item.price_per_hour} / ₹{item.price_per_day}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusPill status={item.doc_verification_status || "unverified"} />
                  </td>
                  <td className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => onToggleAvailable(item)}
                      className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                        item.is_available
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {item.is_available ? "Available" : "Paused"}
                    </button>
                  </td>
                  <td className="py-3 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      aria-expanded={docEquipId === item.id}
                      aria-controls="owner-doc-verify-form"
                      onClick={() => {
                        setDocEquipId(item.id);
                        setDocRef(item.doc_reference || "");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileCheck2 className="w-3 h-3" aria-hidden="true" />
                      Verify Doc
                    </button>
                    <button
                      type="button"
                      aria-expanded={blockEquipId === item.id}
                      aria-controls="owner-block-date-form"
                      onClick={() => setBlockEquipId(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" aria-hidden="true" />
                      Block Date
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="inline-flex items-center p-1.5 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
