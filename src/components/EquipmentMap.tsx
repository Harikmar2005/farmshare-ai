import { useEffect, useRef } from "react";
import L from "leaflet";
import type { EquipmentItem } from "../types.ts";

interface EquipmentMapProps {
  equipment: EquipmentItem[];
  onSelectEquipment: (id: number) => void;
}

export function EquipmentMap({ equipment, onSelectEquipment }: EquipmentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [10.85, 78.65],
      zoom: 7,
      scrollWheelZoom: false,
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

      const marker = L.circleMarker(latlng, {
        radius: 8,
        fillColor: item.is_available ? "#15803D" : "#64748B",
        color: "#FFFFFF",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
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
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Tamil Nadu Equipment Discovery Map
          </h3>
          <p className="text-xs text-slate-600">
            Click any green marker to view rates and send a booking request (Demo Coordinates)
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-600">
          {equipment.length} machines shown
        </span>
      </div>
      <div
        ref={containerRef}
        role="region"
        aria-label="Interactive Tamil Nadu agricultural equipment map"
        className="w-full h-[360px] sm:h-[420px]"
      />
    </div>
  );
}
