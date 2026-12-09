import { ArrowRight, Volume2, VolumeX } from "lucide-react";

import { Button } from "../ui/Button.tsx";
import type { VoiceResponse } from "./useVoiceAssistant.ts";

/** Props for VoiceResponsePanel showing the spoken/text reply, booking steps, and local matches. */
export interface VoiceResponsePanelProps {
  language: "ta" | "en";
  speaking: boolean;
  response: VoiceResponse;
  onSpeakReply: (text: string, lang: "ta" | "en") => void;
  onSelectEquipment: (id: number) => void;
}

/** Renders the bilingual Farm Voice AI answer card, booking guide, and equipment actions. */
export function VoiceResponsePanel({
  language,
  speaking,
  response,
  onSpeakReply,
  onSelectEquipment,
}: VoiceResponsePanelProps) {
  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-600">
              {response.detected_district}
              {response.detected_crop ? ` · ${response.detected_crop}` : ""}
              {response.detected_acres ? ` · ${response.detected_acres} acres` : ""} ·{" "}
              {response.ai_mode === "gemini" ? "Gemini Tamil Assistant" : "Smart Keyword Assistant"}
            </div>
            {speaking && (
              <div
                role="status"
                className="mt-2 px-3 py-1.5 rounded-md bg-[#DCFCE7] text-[#14532D] text-xs font-semibold"
              >
                {language === "ta"
                  ? "குரல் வாசிப்பு இயக்கத்தில் — முழு உரை கீழே:"
                  : "Reading aloud — visual text transcript shown below:"}
              </div>
            )}
            <p lang={response.language} className="text-base text-slate-900 mt-1.5 leading-relaxed">
              {response.reply}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={speaking}
            onClick={() => onSpeakReply(response.reply, response.language)}
            aria-label={
              speaking
                ? language === "ta"
                  ? "நிறுத்து — வாசிப்பை நிறுத்தவும்"
                  : "Stop — Stop audio reply"
                : language === "ta"
                  ? "கேள் — பதிலைக் கேட்கவும்"
                  : "Listen — Listen to reply"
            }
            className={`px-3 py-1.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
              speaking
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-[#DCFCE7] text-[#14532D]"
            }`}
          >
            {speaking ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {speaking
              ? language === "ta"
                ? "நிறுத்து"
                : "Stop"
              : language === "ta"
                ? "கேள்"
                : "Listen"}
          </button>
        </div>

        <div className="pt-3 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-700 mb-2">
            {response.language === "ta" ? "முன்பதிவு படிகள்:" : "How to Book:"}
          </div>
          <ol className="space-y-1 text-xs text-slate-700 list-decimal list-inside">
            {response.booking_steps.map((st, idx) => (
              <li key={idx}>{st}</li>
            ))}
          </ol>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {response.equipment.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="text-xs text-slate-600">
                {item.category_name} · {item.town}, {item.district} · {item.distance_km} km
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                {item.name}
              </div>
              <div lang="ta" className="text-xs text-[#15803D] truncate">
                {item.tamil_name}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-800 mt-1">
                ₹{item.price_per_hour}/hr · ₹{item.price_per_day}/day
              </div>
            </div>
            <Button
              variant="primary"
              onClick={() => onSelectEquipment(item.id)}
              className="gap-1 shrink-0"
            >
              {language === "ta" ? "முன்பதிவு" : "Book"}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
