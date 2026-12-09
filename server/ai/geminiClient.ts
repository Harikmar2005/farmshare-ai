import { GoogleGenAI, Type } from "@google/genai";
import type { z } from "zod";

import { AI_DEFAULT_MODEL, AI_DEFAULT_TIMEOUT_MS } from "../../shared/constants.ts";

export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || AI_DEFAULT_MODEL;
export const GEMINI_TIMEOUT_MS = AI_DEFAULT_TIMEOUT_MS;

type GeminiResponseSchema = NonNullable<
  Parameters<GoogleGenAI["models"]["generateContent"]>[0]["config"]
>["responseSchema"];

export { Type as GeminiSchemaType };

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("AI request timed out")), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Options accepted by the shared callGemini wrapper. */
export interface CallGeminiOptions<T = string> {
  prompt: string;
  schema?: z.ZodType<T>;
  responseSchema?: GeminiResponseSchema;
  timeoutMs?: number;
}

/**
 * Calls the configured Gemini model with timeout, optional JSON schema validation, and null fallback.
 */
export async function callGemini(options: {
  prompt: string;
  timeoutMs?: number;
}): Promise<string | null>;
export async function callGemini<T>(options: {
  prompt: string;
  schema: z.ZodType<T>;
  responseSchema?: GeminiResponseSchema;
  timeoutMs?: number;
}): Promise<T | null>;
export async function callGemini<T>({
  prompt,
  schema,
  responseSchema,
  timeoutMs = GEMINI_TIMEOUT_MS,
}: CallGeminiOptions<T>): Promise<T | string | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        ...(schema
          ? {
              config: {
                responseMimeType: "application/json",
                ...(responseSchema ? { responseSchema } : {}),
              },
            }
          : {}),
      }),
      timeoutMs
    );

    const text = response.text?.trim() || "";
    if (!text) return null;

    if (!schema) {
      return text;
    }

    const parsedJson: unknown = JSON.parse(text);
    const validated = schema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}
