import { INTENDED_USE_ITEMS } from "../../../shared/constants.ts";

/** Props for BookingFulfillmentFields handling pickup/delivery, village, and intended use. */
export interface BookingFulfillmentFieldsProps {
  fulfillment: "Pickup" | "Delivery";
  onFulfillmentChange: (mode: "Pickup" | "Delivery") => void;
  deliveryVillage: string;
  onDeliveryVillageChange: (village: string) => void;
  intendedUse: string;
  onIntendedUseChange: (use: string) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
}

/** Fulfillment mode radio group, conditional delivery village input, intended use, and notes. */
export function BookingFulfillmentFields({
  fulfillment,
  onFulfillmentChange,
  deliveryVillage,
  onDeliveryVillageChange,
  intendedUse,
  onIntendedUseChange,
  notes,
  onNotesChange,
}: BookingFulfillmentFieldsProps) {
  return (
    <>
      <fieldset className="space-y-1.5">
        <legend className="block text-xs font-medium text-slate-700">
          Fulfillment <span lang="ta">/ பெறுதல் முறை</span>
        </legend>
        <div className="grid grid-cols-2 gap-2">
          <label
            htmlFor="booking-fulfillment-pickup"
            className={`flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
              fulfillment === "Pickup"
                ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            <input
              id="booking-fulfillment-pickup"
              type="radio"
              name="booking-fulfillment"
              value="Pickup"
              checked={fulfillment === "Pickup"}
              onChange={() => onFulfillmentChange("Pickup")}
              className="accent-[#15803D]"
            />
            <span>
              Pickup <span lang="ta">/ நேரில்</span>
            </span>
          </label>
          <label
            htmlFor="booking-fulfillment-delivery"
            className={`flex items-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
              fulfillment === "Delivery"
                ? "bg-[#DCFCE7] text-[#14532D] border-[#15803D]"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            <input
              id="booking-fulfillment-delivery"
              type="radio"
              name="booking-fulfillment"
              value="Delivery"
              checked={fulfillment === "Delivery"}
              onChange={() => onFulfillmentChange("Delivery")}
              className="accent-[#15803D]"
            />
            <span>
              Delivery <span lang="ta">/ டெலிவரி</span>
            </span>
          </label>
        </div>
      </fieldset>

      {fulfillment === "Delivery" && (
        <div>
          <label
            htmlFor="booking-delivery-village"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Delivery Village <span lang="ta">/ டெலிவரி கிராமம்</span>
          </label>
          <input
            id="booking-delivery-village"
            type="text"
            required
            value={deliveryVillage}
            onChange={(e) => onDeliveryVillageChange(e.target.value)}
            placeholder="e.g., Orathanadu"
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      )}

      <div>
        <label
          htmlFor="booking-intended-use"
          className="block text-xs font-medium text-slate-700 mb-1"
        >
          Intended Use <span lang="ta">/ பயன்பாட்டு நோக்கம்</span>
        </label>
        <select
          id="booking-intended-use"
          value={intendedUse}
          onChange={(e) => onIntendedUseChange(e.target.value)}
          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          {INTENDED_USE_ITEMS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="booking-notes" className="block text-xs font-medium text-slate-700 mb-1">
          Field Location & Crop Notes <span lang="ta">/ நிலம் & பயிர் குறிப்புகள்</span>
        </label>
        <textarea
          id="booking-notes"
          rows={2}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="e.g., 2.5 acres wet paddy block near main canal"
          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        />
      </div>
    </>
  );
}
