import { useState } from "react";
import { Tractor, Sprout, Droplets, Shield, Wheat, Package, Truck, Wrench } from "lucide-react";

interface EquipmentVisualProps {
  imageUrl: string;
  imageKind?: string;
  name: string;
  categorySlug?: string;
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

export function EquipmentVisual({
  imageUrl,
  imageKind,
  name,
  categorySlug,
  className = "w-full h-48",
}: EquipmentVisualProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !imageUrl) {
    return (
      <div
        className={`${className} bg-[#EEF4E9] flex flex-col items-center justify-center p-4 text-center border-b border-slate-200`}
      >
        <CategoryGlyph slug={categorySlug} />
        <span className="mt-2 text-xs font-medium text-slate-600 line-clamp-2 max-w-[200px]">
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
