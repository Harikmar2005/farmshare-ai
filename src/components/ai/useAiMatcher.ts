import { type FormEvent, useState } from "react";

import { apiFetch } from "../../lib/api.ts";
import type { AiRecommendationItem } from "../../types.ts";

/** Result payload from POST /api/ai/match. */
export interface AiMatcherResultData {
  ai_mode: "gemini" | "fallback";
  summary: string;
  confidence_level?: "high" | "medium" | "low";
  confidence_reason?: string;
  missing_info_warnings?: string[];
  cost_comparison?: Array<{
    equipment_id: number;
    name: string;
    base_rental_inr: number;
    total_estimated_inr: number;
  }>;
  alternatives?: AiRecommendationItem[];
  recommendations: AiRecommendationItem[];
}

interface UseAiMatcherParams {
  defaultDistrict: string;
  defaultAcres: number;
  defaultCrop: string;
}

/** Manages form fields, validation state, and API requests for the AI Equipment Matcher. */
export function useAiMatcher({ defaultDistrict, defaultAcres, defaultCrop }: UseAiMatcherParams) {
  const [cropType, setCropType] = useState(defaultCrop);
  const [activity, setActivity] = useState("Paddy field preparation");
  const [requiredEquipment, setRequiredEquipment] = useState("");
  const [farmSizeAcres, setFarmSizeAcres] = useState(String(defaultAcres));
  const [district, setDistrict] = useState(defaultDistrict);
  const [requiredDate, setRequiredDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [budget, setBudget] = useState("4500");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AiMatcherResultData | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const payload = {
        cropType,
        activity,
        requiredEquipment: requiredEquipment.trim() || undefined,
        farmSizeAcres: Number(farmSizeAcres) || 2,
        district,
        requiredDate,
        budget: budget ? Number(budget) : undefined,
      };
      const data = await apiFetch<AiMatcherResultData>("/api/ai/match", {
        method: "POST",
        dedupeKey: `ai-match:${JSON.stringify(payload)}`,
        body: JSON.stringify(payload),
      });
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI matching service is temporarily unavailable. Please try again shortly."
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    cropType,
    setCropType,
    activity,
    setActivity,
    requiredEquipment,
    setRequiredEquipment,
    farmSizeAcres,
    setFarmSizeAcres,
    district,
    setDistrict,
    requiredDate,
    setRequiredDate,
    budget,
    setBudget,
    loading,
    error,
    result,
    handleSubmit,
  };
}
