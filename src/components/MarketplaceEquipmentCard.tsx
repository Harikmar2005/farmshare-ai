import { MapPin, Star } from "lucide-react";
import { memo } from "react";

import type { EquipmentItem } from "../types.ts";
import { EquipmentVisual } from "./EquipmentVisual.tsx";

/** Props for rendering an equipment card or list row in MarketplaceView. */
export interface MarketplaceEquipmentCardProps {
  /** Equipment item data to display. */
  item: EquipmentItem;
  /** Whether low-bandwidth icon mode is active. */
  lowBandwidth: boolean;
  /** Callback invoked when the farmer inspects or books this equipment. */
  onSelectEquipment: (id: number) => void;
}

/** Memoized grid card displaying equipment photo/icon, specs summary, distance, and pricing. */
export const EquipmentGridCard = memo(function EquipmentGridCard({
  item,
  lowBandwidth,
  onSelectEquipment,
}: MarketplaceEquipmentCardProps) {
  return (
    <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div>
        <EquipmentVisual
          imageUrl={item.image_url}
          imageKind={item.image_kind}
          name={item.name}
          categorySlug={item.category_slug}
          lowBandwidth={lowBandwidth}
          className={lowBandwidth ? "w-full h-32" : "w-full h-48"}
        />

        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span className="truncate">
              {item.category_name} · {item.condition}
              {item.doc_verification_status === "verified" ? " · RC Verified" : ""}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-800 shrink-0">
              <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              {item.rating_avg.toFixed(1)}
            </span>
          </div>

          <h3 className="text-base font-semibold text-slate-900 leading-snug">{item.name}</h3>
          <p lang="ta" className="text-xs font-medium text-[#15803D] truncate">
            {item.tamil_name}
          </p>
          <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">{item.description}</p>
        </div>
      </div>

      <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
            {item.town}, {item.district}
          </span>
          <span className="font-mono tabular-nums text-slate-600 shrink-0">
            {item.distance_km} km
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="font-mono tabular-nums">
            <span className="text-base font-bold text-slate-900">₹{item.price_per_hour}</span>
            <span className="text-xs text-slate-600">/hr</span>
            <span className="text-xs text-slate-600 mx-1.5">·</span>
            <span className="text-xs font-semibold text-slate-700">₹{item.price_per_day}/day</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectEquipment(item.id)}
            className="px-3.5 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Inspect & Book
          </button>
        </div>
      </div>
    </article>
  );
});

/** Memoized compact list row for low-data and high-density marketplace browsing. */
export const EquipmentListRow = memo(function EquipmentListRow({
  item,
  onSelectEquipment,
}: Pick<MarketplaceEquipmentCardProps, "item" | "onSelectEquipment">) {
  return (
    <li className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAF5]">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-800">{item.category_name}</span>
          <span aria-hidden="true">·</span>
          <span>{item.condition}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-800">
            <Star className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            {item.rating_avg.toFixed(1)}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={
              item.is_available ? "font-medium text-[#14532D]" : "font-medium text-slate-700"
            }
          >
            {item.is_available ? "Available" : "Occupied"}
          </span>
        </div>
        <h3 className="text-base font-semibold text-slate-900">{item.name}</h3>
        <p lang="ta" className="text-xs font-medium text-[#15803D]">
          {item.tamil_name}
        </p>
        <p className="text-xs text-slate-700">
          {item.town}, {item.district} ({item.distance_km} km) · {item.business_name}
        </p>
      </div>

      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
        <div className="font-mono tabular-nums text-right">
          <span className="text-base font-bold text-slate-900">₹{item.price_per_hour}</span>
          <span className="text-xs text-slate-600">/hr</span>
          <span className="text-xs text-slate-600 mx-1.5">·</span>
          <span className="text-xs font-semibold text-slate-700">₹{item.price_per_day}/day</span>
        </div>
        <button
          type="button"
          onClick={() => onSelectEquipment(item.id)}
          className="px-3.5 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          Inspect & Book
        </button>
      </div>
    </li>
  );
});
