import { useEffect, useRef, useState } from "react";

import { apiFetch } from "../../lib/api.ts";

/** Equipment recommendation card returned by the Farm Voice AI endpoint. */
export interface VoiceMatch {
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

/** Response payload returned by POST /api/ai/voice. */
export interface VoiceResponse {
  ai_mode: string;
  language: "ta" | "en";
  detected_district: string;
  detected_acres?: number | null;
  detected_crop?: string | null;
  reply: string;
  booking_steps: string[];
  equipment: VoiceMatch[];
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

/** Manages Tamil/English speech recognition, TTS playback, and voice AI API queries. */
export function useVoiceAssistant(defaultDistrict = "Thanjavur") {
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
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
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

  return {
    language,
    setLanguage,
    district,
    setDistrict,
    query,
    setQuery,
    listening,
    speaking,
    voiceStatus,
    loading,
    error,
    response,
    runVoiceQuery,
    toggleSpeechInput,
    speakReply,
  };
}
