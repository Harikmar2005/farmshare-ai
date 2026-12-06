import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX, ArrowRight } from "lucide-react";
import { apiFetch } from "../lib/api.ts";

/** Props for the bilingual Tamil and English voice/text equipment assistant. */
export interface FarmVoiceAssistantProps {
  /** Default district used when no district is spoken or typed in the query. */
  defaultDistrict?: string;
  /** Opens the booking modal for a voice-recommended equipment item. */
  onSelectEquipment: (id: number) => void;
}

interface VoiceMatch {
  id: number;
  name: string;
  tamil_name: string;
  category_name: string;
  district: string;
  town: string;
  distance_km: number;
  price_per_hour: number;
  price_per_day: number;
  image_url: string;
  is_available: boolean;
}

interface VoiceResponse {
  ai_mode: string;
  language: "ta" | "en";
  detected_district: string;
  reply: string;
  booking_steps: string[];
  equipment: VoiceMatch[];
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

const DISTRICTS = ["Thanjavur", "Trichy", "Madurai", "Coimbatore", "Salem", "Erode", "Chennai"];

export function FarmVoiceAssistant({
  defaultDistrict = "Thanjavur",
  onSelectEquipment,
}: FarmVoiceAssistantProps) {
  const [language, setLanguage] = useState<"ta" | "en">("ta");
  const [district, setDistrict] = useState(defaultDistrict);
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState<VoiceResponse | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const runVoiceQuery = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setQuery(trimmed);
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<VoiceResponse>("/api/ai/voice", {
        method: "POST",
        dedupeKey: `voice:${language}:${district}:${trimmed}`,
        body: JSON.stringify({ query: trimmed, language, district }),
      });
      setResponse(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === "ta"
            ? "சேவை தற்காலிகமாக கிடைக்கவில்லை. மீண்டும் முயற்சிக்கவும்."
            : "Voice assistant could not process your request right now."
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeechInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError(
        language === "ta"
          ? "இந்த உலாவியில் குரல் பதிவு ஆதரவு இல்லை. கீழே தமிழில் தட்டச்சு செய்யவும்."
          : "Speech recognition is not supported in this browser. Please type your request below."
      );
      return;
    }

    const recognition = new SpeechCtor();
    recognition.lang = language === "ta" ? "ta-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      setVoiceStatus(
        language === "ta"
          ? `பதிவு செய்யப்பட்ட கேள்வி: ${transcript}`
          : `Captured voice query: ${transcript}`
      );
      if (transcript) {
        void runVoiceQuery(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceStatus("");
      setError(
        language === "ta"
          ? "மைக்ரோஃபோன் அனுமதி கிடைக்கவில்லை. கீழே உரை மூலம் கேட்கலாம்."
          : "Microphone access unavailable. Please type your query below."
      );
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setError("");
    setListening(true);
    setVoiceStatus(
      language === "ta"
        ? "உங்கள் தமிழ் அல்லது ஆங்கிலக் கேள்வியை இப்போது பேசவும்..."
        : "Listening for your farming equipment query..."
    );
    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceStatus("");
      setError(
        language === "ta"
          ? "குரல் பதிவு தொடங்க முடியவில்லை. உரை மூலம் கேட்கவும்."
          : "Could not start voice capture. Please type your question below."
      );
    }
  };

  const speakReply = (text: string, lang: "ta" | "en") => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setError(
        lang === "ta"
          ? "இந்த உலாவியில் குரல் வாசிப்பு (TTS) ஆதரவு இல்லை."
          : "Text-to-speech playback is not supported in this browser."
      );
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLocale = lang === "ta" ? "ta-IN" : "en-IN";
    utterance.lang = targetLocale;
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setError(
        lang === "ta"
          ? "குரல் வாசிப்பில் சிக்கல் ஏற்பட்டது. திரையில் பதிலைப் படிக்கவும்."
          : "Could not play audio reply. Please read the response below."
      );
    };

    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const examples = language === "ta" ? TAMIL_EXAMPLES : ENGLISH_EXAMPLES;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">Farm Voice AI</p>
          <h1
            lang={language}
            className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 text-balance"
          >
            {language === "ta"
              ? "விவசாய குரல் உதவியாளர் — தமிழில் இயந்திரம் தேடுங்கள்"
              : "Bilingual Tamil & English Agricultural Machinery Assistant"}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {language === "ta"
              ? "குரல் அல்லது உரை மூலம் அருகிலுள்ள வேளாண் இயந்திரங்கள் மற்றும் முன்பதிவு விவரங்களைப் பெறுங்கள்."
              : "Speak or type naturally in Tamil or English to search local machinery and understand booking steps."}
          </p>
        </div>

        <div
          role="group"
          aria-label={language === "ta" ? "மொழி தேர்வு" : "Select language"}
          className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0 self-start"
        >
          <button
            type="button"
            aria-pressed={language === "ta"}
            onClick={() => setLanguage("ta")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              language === "ta" ? "bg-white text-[#14532D] shadow-xs" : "text-slate-700"
            }`}
          >
            தமிழ் (Tamil)
          </button>
          <button
            type="button"
            aria-pressed={language === "en"}
            onClick={() => setLanguage("en")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              language === "en" ? "bg-white text-[#14532D] shadow-xs" : "text-slate-700"
            }`}
          >
            English
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div>
            <label htmlFor="voice-district" className="sr-only">
              {language === "ta" ? "மாவட்டம்" : "Your District"}
            </label>
            <select
              id="voice-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white sm:w-44"
            >
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 flex gap-2">
            <label htmlFor="voice-query-input" className="sr-only">
              {language === "ta" ? "உங்கள் விவசாய கேள்வி" : "Your farming equipment question"}
            </label>
            <input
              id="voice-query-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "voice-query-error" : undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runVoiceQuery(query);
                }
              }}
              placeholder={
                language === "ta"
                  ? "உங்கள் கேள்வியை தட்டச்சு செய்யவும் அல்லது மைக் அழுத்தவும்..."
                  : "Ask about nearby tractors, harvesters, or booking steps..."
              }
              className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#15803D]"
            />

            <button
              type="button"
              onClick={toggleSpeechInput}
              aria-pressed={listening}
              aria-label={
                listening
                  ? language === "ta"
                    ? "கேட்கிறது... குரல் பதிவை நிறுத்து"
                    : "Listening... Stop voice listening"
                  : language === "ta"
                    ? "பேசுக — குரல் பதிவைத் தொடங்கு"
                    : "Speak — Start voice input"
              }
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
              <span className="hidden sm:inline">
                {listening
                  ? language === "ta"
                    ? "கேட்கிறது..."
                    : "Listening..."
                  : language === "ta"
                    ? "பேசுக"
                    : "Speak"}
              </span>
            </button>

            <button
              type="button"
              disabled={loading || !query.trim()}
              onClick={() => void runVoiceQuery(query)}
              className="px-4 py-2.5 bg-[#15803D] hover:bg-[#14532D] disabled:bg-slate-200 disabled:text-slate-700 text-white rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{loading ? "..." : language === "ta" ? "கேள்" : "Ask"}</span>
            </button>
          </div>
        </div>

        <p lang={language} className="text-xs text-slate-600">
          {language === "ta"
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
            {language === "ta" ? "மாதிரி தமிழ் கட்டளைகள்:" : "Sample questions:"}
          </div>
          <div className="flex flex-wrap gap-2">
            {examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void runVoiceQuery(ex)}
                className="px-3 py-1.5 text-xs bg-[#F8FAF5] hover:bg-[#DCFCE7] border border-slate-200 rounded-lg text-slate-700 cursor-pointer text-left"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div
          id="voice-query-error"
          role="alert"
          className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
        >
          {error}
        </div>
      )}

      <div aria-live="polite">
        {response && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-600">
                    {response.detected_district} ·{" "}
                    {response.ai_mode === "gemini"
                      ? "Gemini Tamil Assistant"
                      : "Smart Keyword Assistant"}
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
                  <p
                    lang={response.language}
                    className="text-base text-slate-900 mt-1.5 leading-relaxed"
                  >
                    {response.reply}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={speaking}
                  onClick={() => speakReply(response.reply, response.language)}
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
                  <button
                    type="button"
                    onClick={() => onSelectEquipment(item.id)}
                    className="px-3.5 py-2 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {language === "ta" ? "முன்பதிவு" : "Book"}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
