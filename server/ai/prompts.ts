import { z } from "zod";

import { GeminiSchemaType } from "./geminiClient.ts";

export const geminiMatchOutputSchema = z.object({
  summary: z.string().trim().min(5).max(500).optional(),
  explanations: z
    .array(
      z.object({
        equipment_id: z.number().int().positive(),
        reason: z.string().trim().min(5).max(400),
      })
    )
    .optional(),
});

export const GEMINI_MATCH_RESPONSE_SCHEMA = {
  type: GeminiSchemaType.OBJECT,
  properties: {
    summary: { type: GeminiSchemaType.STRING },
    explanations: {
      type: GeminiSchemaType.ARRAY,
      items: {
        type: GeminiSchemaType.OBJECT,
        properties: {
          equipment_id: { type: GeminiSchemaType.INTEGER },
          reason: { type: GeminiSchemaType.STRING },
        },
      },
    },
  },
};

export interface MatchPromptCandidate {
  equipment_id: number;
  name: string;
  category: string;
  distance_km: number;
  estimated_cost_inr: number;
  available: boolean;
  match_score: number;
}

/** Builds the agronomy equipment explanation prompt using verified database candidates. */
export function buildMatchPrompt(params: {
  cropType: string;
  activity: string;
  requiredEquipment?: string;
  acres: number;
  district: string;
  requiredDate?: string;
  budget?: number;
  candidates: MatchPromptCandidate[];
}): string {
  return `You are an agronomy equipment advisor for Tamil Nadu farmers on FarmShare AI.
Farmer request:
- Crop: ${params.cropType}
- Activity: ${params.activity}
- Requested Equipment Keyword: ${params.requiredEquipment || "Any suitable"}
- Farm Size: ${params.acres} acres
- District: ${params.district}
- Date: ${params.requiredDate || "Flexible"}
- Budget: ${params.budget ? `INR ${params.budget}` : "Flexible"}

Below are the ONLY real database-verified equipment items available. Do NOT invent any equipment, prices, availability, or distances. Return concise, practical 1-2 sentence explanations for each equipment_id explaining why it suits this farmer's crop, acreage, and cost.
Candidates:
${JSON.stringify(params.candidates)}`;
}

/** Builds the Tamil Nadu agronomy tip prompt for an activity plan sequence. */
export function buildActivityPlanPrompt(params: {
  activity: string;
  cropType: string;
  acres: number;
  district: string;
  equipmentSequence: string[];
}): string {
  return `Give a practical 2-sentence Tamil Nadu agronomy tip for a farmer performing "${params.activity}" for "${params.cropType}" on ${params.acres} acres in ${params.district}, referencing this equipment sequence: ${params.equipmentSequence.join(" -> ")}.`;
}

export interface VoicePromptCandidate {
  name: string;
  tamil_name: string;
  district: string;
  distance_km: number;
  price_per_hour_inr: number;
  price_per_day_inr: number;
}

/** Builds the bilingual Farm Voice AI prompt constrained to verified listings. */
export function buildVoiceAssistantPrompt(params: {
  query: string;
  isTamil: boolean;
  detectedDistrict: string;
  matches: VoicePromptCandidate[];
}): string {
  return `You are Farm Voice AI, a warm and practical agricultural machinery assistant for Tamil Nadu farmers.
User question: "${params.query}"
Preferred response language: ${params.isTamil ? "Tamil (தமிழ்)" : "English"}
Detected location: ${params.detectedDistrict}

Only reference these verified database listings (do not invent other machines or prices):
${JSON.stringify(params.matches)}

Respond in ${params.isTamil ? "clear, natural Tamil" : "clear, simple English"} in 3-4 concise sentences: directly answer the farmer's question, recommend the best matching machine(s) with exact INR rates, and mention how to book on FarmShare AI.`;
}
