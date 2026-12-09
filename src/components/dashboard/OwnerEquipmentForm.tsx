import { Upload } from "lucide-react";
import { type FormEvent, useState } from "react";

import { TAMIL_NADU_DISTRICTS } from "../../../shared/constants.ts";
import { apiFetch } from "../../lib/api.ts";
import type { EquipmentCategory } from "../../types.ts";

const INPUT_CLS = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg";
const DEFAULT_EQUIP_IMG = "/src/assets/images/equip_tractor_rotavator_1796303237658.webp";

/** Props for the equipment listing creation form in OwnerDashboard. */
export interface OwnerEquipmentFormProps {
  /** Available machinery categories from the catalog. */
  categories: EquipmentCategory[];
  /** Callback invoked when a listing is published successfully. */
  onPublished: (message: string) => void;
  /** Callback invoked when an upload or submission error occurs. */
  onError: (message: string) => void;
}

/** Form allowing verified or pending owners to upload photos and publish new agricultural machinery. */
export function OwnerEquipmentForm({ categories, onPublished, onError }: OwnerEquipmentFormProps) {
  const [name, setName] = useState("");
  const [tamilName, setTamilName] = useState("");
  const [categoryId, setCategoryId] = useState("1");
  const [priceHour, setPriceHour] = useState("550");
  const [priceDay, setPriceDay] = useState("3400");
  const [district, setDistrict] = useState("Thanjavur");
  const [town, setTown] = useState("");
  const [condition, setCondition] = useState("Excellent");
  const [description, setDescription] = useState("");
  const [crops, setCrops] = useState("Paddy, Sugarcane");
  const [docRef, setDocRef] = useState("");
  const [uploadedImageUrl, setUploadedImageUrl] = useState(DEFAULT_EQUIP_IMG);
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    onError("");
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await apiFetch<{ image_url: string }>("/api/upload", {
        method: "POST",
        body: fd,
      });
      setUploadedImageUrl(res.image_url);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onError("");
    try {
      await apiFetch("/api/equipment", {
        method: "POST",
        body: JSON.stringify({
          category_id: Number(categoryId),
          name,
          tamil_name: tamilName || name,
          description,
          image_url: uploadedImageUrl,
          price_per_hour: Number(priceHour),
          price_per_day: Number(priceDay),
          district,
          town: town || district,
          village: town || district,
          condition,
          doc_reference: docRef.trim(),
          suitable_crops: crops
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          suitable_activities: ["Field operations"],
          specifications: { OwnerManaged: "Yes" },
        }),
      });
      setName("");
      setTamilName("");
      setDescription("");
      setDocRef("");
      onPublished("Equipment listing published.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to create listing.");
    }
  };

  const fields = [
    [
      "owner-equip-name",
      "Equipment Name",
      "text",
      name,
      setName,
      "e.g., Mahindra 475 DI Tractor",
      true,
      undefined,
    ],
    [
      "owner-equip-tamil",
      "Tamil Name (Optional)",
      "text",
      tamilName,
      setTamilName,
      "மஹிந்திரா டிராக்டர்",
      false,
      undefined,
    ],
    [
      "owner-equip-hr",
      "Price per Hour (₹)",
      "number",
      priceHour,
      setPriceHour,
      undefined,
      true,
      50,
    ],
    ["owner-equip-day", "Price per Day (₹)", "number", priceDay, setPriceDay, undefined, true, 200],
    ["owner-equip-town", "Town / Village", "text", town, setTown, "e.g., Vallam", false, undefined],
    ["owner-equip-crops", "Suitable Crops", "text", crops, setCrops, undefined, false, undefined],
    [
      "owner-equip-doc",
      "RC / Serial Document Ref (Optional)",
      "text",
      docRef,
      setDocRef,
      "e.g., TN-49-AG-4412",
      false,
      undefined,
    ],
  ] as const;

  return (
    <form
      id="owner-add-equipment-form"
      onSubmit={(e) => void handleSubmit(e)}
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
    >
      <h2 className="text-base font-semibold text-slate-900">List Agricultural Equipment</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {fields.map(([id, label, type, val, setter, ph, req, minVal]) => (
          <div key={id}>
            <label htmlFor={id} className="block text-xs font-medium text-slate-700 mb-1">
              {label}
            </label>
            <input
              id={id}
              type={type}
              required={req}
              min={minVal}
              value={val}
              onChange={(e) => setter(e.target.value)}
              placeholder={ph}
              className={type === "number" ? `${INPUT_CLS} font-mono tabular-nums` : INPUT_CLS}
            />
          </div>
        ))}
        <div>
          <label
            htmlFor="owner-equip-category"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Category
          </label>
          <select
            id="owner-equip-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor="owner-equip-cond"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Condition
          </label>
          <select
            id="owner-equip-cond"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            <option value="Excellent">Excellent</option>
            <option value="Good">Good</option>
            <option value="Fair">Fair</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="owner-equip-dist"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            District
          </label>
          <select
            id="owner-equip-dist"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="owner-equip-desc" className="block text-xs font-medium text-slate-700 mb-1">
          Description
        </label>
        <textarea
          id="owner-equip-desc"
          rows={2}
          required
          minLength={10}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe capacity, attachments included, and operator availability..."
          className={INPUT_CLS}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="inline-flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 cursor-pointer hover:bg-slate-50">
          <Upload className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
          <span>{uploading ? "Uploading..." : "Upload Equipment Photo (JPEG/PNG/WebP)"}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImageUpload(file);
            }}
          />
        </label>
        <button
          type="submit"
          className="px-5 py-2.5 bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Publish Listing
        </button>
      </div>
    </form>
  );
}
