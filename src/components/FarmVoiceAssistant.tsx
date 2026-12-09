import { ErrorMessage } from "./ui/ErrorMessage.tsx";
import { useVoiceAssistant } from "./voice/useVoiceAssistant.ts";
import { VoiceQueryControls } from "./voice/VoiceQueryControls.tsx";
import { VoiceResponsePanel } from "./voice/VoiceResponsePanel.tsx";

/** Props for the bilingual Tamil and English voice/text equipment assistant. */
export interface FarmVoiceAssistantProps {
  /** Default district used when no district is spoken or typed in the query. */
  defaultDistrict?: string;
  /** Opens the booking modal for a voice-recommended equipment item. */
  onSelectEquipment: (id: number) => void;
}

const TAMIL_EXAMPLES = [
  "எனக்கு நெல் அறுவடைக்கு இயந்திரம் வேண்டும்",
  "எனக்கு அருகில் டிராக்டர் கிடைக்குமா?",
  "ஒரு ஏக்கர் நிலத்திற்கு எந்த இயந்திரம் தேவை?",
  "தஞ்சாவூரில் ட்ரோன் தெளிப்பான் வாடகை எவ்வளவு?",
];

const ENGLISH_EXAMPLES = [
  "I need a combine harvester for paddy near Thanjavur",
  "Is there a power tiller available for 2 acres in Coimbatore?",
  "Recommend irrigation pumps for banana cultivation",
];

/** Bilingual Tamil and English voice/text assistant for machinery recommendations. */
export function FarmVoiceAssistant({
  defaultDistrict = "Thanjavur",
  onSelectEquipment,
}: FarmVoiceAssistantProps) {
  const voice = useVoiceAssistant(defaultDistrict);
  const isTamil = voice.language === "ta";
  const examples = isTamil ? TAMIL_EXAMPLES : ENGLISH_EXAMPLES;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">Farm Voice AI</p>
          <h1
            lang={voice.language}
            className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 text-balance"
          >
            {isTamil
              ? "விவசாய குரல் உதவியாளர் — தமிழில் இயந்திரம் தேடுங்கள்"
              : "Bilingual Tamil & English Agricultural Machinery Assistant"}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isTamil
              ? "குரல் அல்லது உரை மூலம் அருகிலுள்ள வேளாண் இயந்திரங்கள் மற்றும் முன்பதிவு விவரங்களைப் பெறுங்கள்."
              : "Speak or type naturally in Tamil or English to search local machinery and understand booking steps."}
          </p>
        </div>

        <div
          role="group"
          aria-label={isTamil ? "மொழி தேர்வு" : "Select language"}
          className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0 self-start"
        >
          <button
            type="button"
            aria-pressed={isTamil}
            onClick={() => voice.setLanguage("ta")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              isTamil ? "bg-white text-[#14532D] shadow-xs" : "text-slate-700"
            }`}
          >
            தமிழ் (Tamil)
          </button>
          <button
            type="button"
            aria-pressed={!isTamil}
            onClick={() => voice.setLanguage("en")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              !isTamil ? "bg-white text-[#14532D] shadow-xs" : "text-slate-700"
            }`}
          >
            English
          </button>
        </div>
      </div>

      <VoiceQueryControls
        language={voice.language}
        district={voice.district}
        onDistrictChange={voice.setDistrict}
        query={voice.query}
        onQueryChange={voice.setQuery}
        error={voice.error}
        listening={voice.listening}
        loading={voice.loading}
        voiceStatus={voice.voiceStatus}
        examples={examples}
        onToggleSpeech={voice.toggleSpeechInput}
        onRunQuery={voice.runVoiceQuery}
      />

      <ErrorMessage id="voice-query-error" message={voice.error} tone="warning" />

      <div aria-live="polite">
        {voice.response && (
          <VoiceResponsePanel
            language={voice.language}
            speaking={voice.speaking}
            response={voice.response}
            onSpeakReply={voice.speakReply}
            onSelectEquipment={onSelectEquipment}
          />
        )}
      </div>
    </section>
  );
}
