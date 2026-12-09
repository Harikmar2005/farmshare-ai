import type { FormEvent } from "react";

import { TAMIL_NADU_DISTRICTS } from "../../../../shared/constants.ts";
import { Button } from "../../ui/Button.tsx";

/** Props for FarmerProfileForm inline farm metadata editor. */
export interface FarmerProfileFormProps {
  district: string;
  onDistrictChange: (district: string) => void;
  town: string;
  onTownChange: (town: string) => void;
  acres: string;
  onAcresChange: (acres: string) => void;
  crops: string;
  onCropsChange: (crops: string) => void;
  onSubmit: (e: FormEvent) => Promise<void>;
}

/** Inline farm profile editor for district, village, acreage, and primary crops. */
export function FarmerProfileForm({
  district,
  onDistrictChange,
  town,
  onTownChange,
  acres,
  onAcresChange,
  crops,
  onCropsChange,
  onSubmit,
}: FarmerProfileFormProps) {
  return (
    <form
      id="farmer-profile-form"
      onSubmit={(e) => void onSubmit(e)}
      className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
    >
      <div>
        <label
          htmlFor="farmer-prof-district"
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          District
        </label>
        <select
          id="farmer-prof-district"
          value={district}
          onChange={(e) => onDistrictChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          {TAMIL_NADU_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="farmer-prof-town" className="block text-xs font-medium text-slate-700 mb-1">
          Village / Town
        </label>
        <input
          id="farmer-prof-town"
          type="text"
          value={town}
          onChange={(e) => onTownChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>
      <div>
        <label
          htmlFor="farmer-prof-acres"
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Acres
        </label>
        <input
          id="farmer-prof-acres"
          type="number"
          step="0.5"
          value={acres}
          onChange={(e) => onAcresChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
        />
      </div>
      <div>
        <label
          htmlFor="farmer-prof-crops"
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Primary Crops
        </label>
        <input
          id="farmer-prof-crops"
          type="text"
          value={crops}
          onChange={(e) => onCropsChange(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>
      <Button type="submit" size="md" className="py-2 text-sm">
        Save Profile
      </Button>
    </form>
  );
}
