import { Mic, MicOff, Send } from "lucide-react";

import { TAMIL_NADU_DISTRICTS } from "../../../shared/constants.ts";
import { Button } from "../ui/Button.tsx";

/** Props for VoiceQueryControls rendering district selector, speech button, and sample prompts. */
export interface VoiceQueryControlsProps {
  language: "ta" | "en";
  district: string;
  onDistrictChange: (district: string) => void;
  query: string;
  onQueryChange: (query: string) => void;
  error: string;
  listening: boolean;
  loading: boolean;
  voiceStatus: string;
  examples: string[];
  onToggleSpeech: () => void;
  onRunQuery: (q: string) => Promise<void>;
}

function getMicAriaLabel(listening: boolean, language: "ta" | "en"): string {
  if (listening) {
    return language === "ta"
      ? "கேட்கிறது... குரல் பதிவை நிறுத்து"
      : "Listening... Stop voice listening";
  }
  return language === "ta" ? "பேசுக — குரல் பதிவைத் தொடங்கு" : "Speak — Start voice input";
}

function getMicTextLabel(listening: boolean, language: "ta" | "en"): string {
  if (listening) return language === "ta" ? "கேட்கிறது..." : "Listening...";
  return language === "ta" ? "பேசுக" : "Speak";
}

/** Voice/text input bar, speech recognition toggle, and clickable bilingual sample prompts. */
export function VoiceQueryControls({
  language,
  district,
  onDistrictChange,
  query,
  onQueryChange,
  error,
  listening,
  loading,
  voiceStatus,
  examples,
  onToggleSpeech,
  onRunQuery,
}: VoiceQueryControlsProps) {
  const isTamil = language === "ta";

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div>
          <label htmlFor="voice-district" className="sr-only">
            {isTamil ? "மாவட்டம்" : "Your District"}
          </label>
          <select
            id="voice-district"
            value={district}
            onChange={(e) => onDistrictChange(e.target.value)}
            className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white sm:w-44"
          >
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 flex gap-2">
          <label htmlFor="voice-query-input" className="sr-only">
            {isTamil ? "உங்கள் விவசாய கேள்வி" : "Your farming equipment question"}
          </label>
          <input
            id="voice-query-input"
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "voice-query-error" : undefined}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void onRunQuery(query);
              }
            }}
            placeholder={
              isTamil
                ? "உங்கள் கேள்வியை தட்டச்சு செய்யவும் அல்லது மைக் அழுத்தவும்..."
                : "Ask about nearby tractors, harvesters, or booking steps..."
            }
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
          />

          <button
            type="button"
            onClick={onToggleSpeech}
            aria-pressed={listening}
            aria-label={getMicAriaLabel(listening, language)}
            className={`px-4 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0 ${
              listening
                ? "bg-red-600 text-white"
                : "bg-[#DCFCE7] text-[#14532D] hover:bg-emerald-200"
            }`}
          >
            {listening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{getMicTextLabel(listening, language)}</span>
          </button>

          <Button
            size="md"
            disabled={loading || !query.trim()}
            onClick={() => void onRunQuery(query)}
            className="shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? "..." : isTamil ? "கேள்" : "Ask"}</span>
          </Button>
        </div>
      </div>

      <p lang={language} className="text-xs text-slate-600">
        {isTamil
          ? "மைக்ரோஃபோன் தேவையில்லை — கீழே தட்டச்சு செய்தோ அல்லது மாதிரி கேள்விகளைத் தேர்ந்தெடுத்தோ பயன்படுத்தலாம்."
          : "No microphone required — type any question above or pick a sample prompt below."}
      </p>

      {voiceStatus && (
        <p aria-live="polite" className="text-xs font-medium text-[#14532D]">
          {voiceStatus}
        </p>
      )}

      <div>
        <div className="text-xs text-slate-600 mb-2">
          {isTamil ? "மாதிரி தமிழ் கட்டளைகள்:" : "Sample questions:"}
        </div>
        <div className="flex flex-wrap gap-2">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => void onRunQuery(ex)}
              className="px-3 py-1.5 text-xs bg-[#F8FAF5] hover:bg-[#DCFCE7] border border-slate-200 rounded-lg text-slate-700 cursor-pointer text-left"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
