import L from "leaflet";
import { useEffect, useRef } from "react";

import type { EquipmentItem } from "../types.ts";

/** Props for the interactive Leaflet OpenStreetMap discovery map. */
export interface EquipmentMapProps {
  /** Equipment listings to plot as markers across Tamil Nadu. */
  equipment: EquipmentItem[];
  /** Handler called when a user clicks Inspect & Book inside a marker popup. */
  onSelectEquipment: (id: number) => void;
  /** Optional handler to switch back to accessible List view. */
  onSwitchToList?: () => void;
}

/** Interactive Leaflet OpenStreetMap view plotting Tamil Nadu agricultural equipment markers. */
export function EquipmentMap({ equipment, onSelectEquipment, onSwitchToList }: EquipmentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [10.85, 78.65],
      zoom: 7,
      scrollWheelZoom: false,
      keyboard: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    for (const item of equipment) {
      if (!item.latitude || !item.longitude) continue;
      const latlng: L.LatLngExpression = [item.latitude, item.longitude];
      bounds.push(latlng);

      const icon = L.divIcon({
        className: "",
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html: `<span style="display:block;width:16px;height:16px;border-radius:9999px;background:${
          item.is_available ? "#15803D" : "#475569"
        };border:2px solid #FFFFFF;box-shadow:0 1px 3px rgba(15,23,42,0.35);"></span>`,
      });

      const marker = L.marker(latlng, {
        icon,
        keyboard: true,
        title: `${item.name} — ${item.town}, ${item.district}`,
        alt: `${item.name} (${item.town}, ${item.district})`,
      });

      const wrapper = document.createElement("div");
      wrapper.className = "space-y-1.5 min-w-[200px]";

      const titleEl = document.createElement("div");
      titleEl.className = "font-semibold text-slate-900 text-sm";
      titleEl.textContent = item.name;

      const metaEl = document.createElement("div");
      metaEl.className = "text-xs text-slate-600";
      metaEl.textContent = `${item.category_name} · ${item.town}, ${item.district}`;

      const priceEl = document.createElement("div");
      priceEl.className = "text-xs font-semibold text-[#15803D]";
      priceEl.textContent = `₹${item.price_per_hour}/hr · ₹${item.price_per_day}/day`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "mt-1 w-full px-3 py-1.5 bg-[#15803D] text-white text-xs font-semibold rounded-md cursor-pointer";
      btn.textContent = "Inspect & Book";
      btn.setAttribute("aria-label", `Inspect and book ${item.name}`);
      btn.onclick = () => onSelectEquipment(item.id);

      wrapper.appendChild(titleEl);
      wrapper.appendChild(metaEl);
      wrapper.appendChild(priceEl);
      wrapper.appendChild(btn);

      marker.bindPopup(wrapper);
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 11 });
    }
  }, [equipment, onSelectEquipment]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Tamil Nadu Equipment Discovery Map
          </h3>
          <p id="equipment-map-instructions" className="text-xs text-slate-600">
            Click or tab to any marker to view rates and book, use arrow keys to pan and +/- to
            zoom, or use List view.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {equipment.length} machines shown
          </span>
          {onSwitchToList && (
            <button
              type="button"
              onClick={onSwitchToList}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 hover:border-[#15803D] cursor-pointer"
            >
              Switch to List view
            </button>
          )}
        </div>
      </div>
      <div
        ref={containerRef}
        role="region"
        aria-label="Interactive Tamil Nadu agricultural equipment map"
        aria-describedby="equipment-map-instructions"
        className="w-full h-[360px] sm:h-[420px] focus:outline-2 focus:outline-[#15803D]"
      />
    </div>
  );
}

export default EquipmentMap;
