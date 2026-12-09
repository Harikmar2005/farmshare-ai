import { Droplets, Package, Shield, Sprout, Tractor, Truck, Wheat, Wrench } from "lucide-react";
import { useState } from "react";

/** Props for rendering equipment photography with low-bandwidth SVG icon fallback. */
export interface EquipmentVisualProps {
  /** Image asset path or uploaded file URL. */
  imageUrl: string;
  /** Optional visual hint such as photo or svg category badge. */
  imageKind?: string;
  /** Equipment title used for alt text and fallback captions. */
  name: string;
  /** Category slug determining the fallback agricultural icon glyph. */
  categorySlug?: string;
  /** When true, skips image loading to save rural mobile bandwidth. */
  lowBandwidth?: boolean;
  /** Optional Tailwind sizing classes for the visual container. */
  className?: string;
}

function CategoryGlyph({ slug }: { slug?: string }) {
  const props = { className: "w-10 h-10 text-[#15803D]" };
  switch (slug) {
    case "sowing-planting":
      return <Sprout {...props} />;
    case "irrigation":
      return <Droplets {...props} />;
    case "crop-protection":
      return <Shield {...props} />;
    case "harvesting":
      return <Wheat {...props} />;
    case "post-harvesting":
      return <Package {...props} />;
    case "transportation":
      return <Truck {...props} />;
    case "small-farming-tools":
      return <Wrench {...props} />;
    default:
      return <Tractor {...props} />;
  }
}

/** Renders equipment photography with automatic SVG glyph fallback and low-bandwidth mode support. */
export function EquipmentVisual({
  imageUrl,
  imageKind,
  name,
  categorySlug,
  lowBandwidth = false,
  className = "w-full h-48",
}: EquipmentVisualProps) {
  const [failed, setFailed] = useState(false);

  if (lowBandwidth || failed || !imageUrl) {
    return (
      <div
        className={`${className} bg-[#EEF4E9] flex flex-col items-center justify-center p-4 text-center border-b border-slate-200`}
        aria-label={lowBandwidth ? `${name} (low-bandwidth icon preview)` : name}
      >
        <CategoryGlyph slug={categorySlug} />
        <span className="mt-2 text-xs font-medium text-slate-700 line-clamp-2 max-w-[200px]">
          {name}
        </span>
      </div>
    );
  }

  return (
    <div className={`${className} relative overflow-hidden bg-[#EEF4E9]`}>
      <img
        src={imageUrl}
        alt={name}
        width={800}
        height={597}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
      {imageKind && imageKind.startsWith("svg:") && (
        <div
          aria-hidden="true"
          className="absolute bottom-2 right-2 w-8 h-8 rounded-md bg-white/95 border border-slate-200 flex items-center justify-center shadow-xs"
        >
          <CategoryGlyph slug={categorySlug} />
        </div>
      )}
    </div>
  );
}
