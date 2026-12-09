import { DISTRICT_COORDS, haversineKm } from "../db.ts";
import { callGemini } from "./geminiClient.ts";
import { getCandidateEquipment } from "./matching.ts";
import { buildVoiceAssistantPrompt } from "./prompts.ts";

const DISTRICT_ALIASES: Record<string, string[]> = {
  Thanjavur: ["thanjavur", "தஞ்சாவூர்", "தஞ்சாவூ", "தஞ்சை"],
  Trichy: ["trichy", "tiruchirappalli", "திருச்சி"],
  Madurai: ["madurai", "மதுரை"],
  Coimbatore: ["coimbatore", "kovai", "கோவை", "கோயம்புத்தூர்", "கோயம்புத்தூ"],
  Salem: ["salem", "சேலம்", "சேலத்"],
  Erode: ["erode", "ஈரோடு", "ஈரோட்"],
  Chennai: ["chennai", "சென்னை"],
};

const KEYWORD_GROUPS: Array<{ terms: string[]; matchers: string[] }> = [
  {
    terms: ["அறுவடை", "harvest", "combine", "reaper", "நெல் அறுவடை"],
    matchers: ["harvester", "reaper", "thresher"],
  },
  {
    terms: ["டிராக்டர்", "tractor", "உழவு", "நிலம்", "ரோட்டாவேட்டர்", "rotavator", "plough"],
    matchers: ["tractor", "rotavator", "plough", "cultivator", "tiller"],
  },
  {
    terms: ["நடவு", "transplanter", "விதை", "seed", "planter"],
    matchers: ["transplanter", "seed", "planter"],
  },
  {
    terms: ["தெளிப்பான்", "drone", "sprayer", "பூச்சி", "களை", "weeder"],
    matchers: ["drone", "sprayer", "weeder", "brush cutter"],
  },
  {
    terms: ["நீர்", "பம்ப்", "pump", "irrigation", "பாசனம்", "sprinkler"],
    matchers: ["pump", "sprinkler", "tanker"],
  },
  {
    terms: ["வண்டி", "trailer", "truck", "போக்குவரத்து", "டிரெய்லர்"],
    matchers: ["trailer", "truck"],
  },
  {
    terms: ["ஒரு ஏக்கர்", "1 acre", "small", "சிறு", "கருவி"],
    matchers: ["tiller", "reaper", "weeder", "brush"],
  },
];

const BOOKING_STEPS_TA = [
  "கீழே உள்ள பொருத்தமான இயந்திரத்தைத் தேர்ந்தெடுக்கவும்.",
  "தேவைப்படும் தேதி மற்றும் மணிநேரம்/நாட்களைத் தேர்வு செய்யவும்.",
  "உடனடி மதிப்பிடப்பட்ட வாடகையைப் பார்த்து 'Booking Request' அனுப்பவும்.",
];

const BOOKING_STEPS_EN = [
  "Select a matching machine card below.",
  "Pick your date and hours or days needed.",
  "Review the calculated estimate and submit your booking request.",
];

const TAMIL_ACRE_WORDS: Array<[string, number]> = [
  ["ஒரு ஏக்கர்", 1],
  ["இரண்டு ஏக்கர்", 2],
  ["மூன்று ஏக்கர்", 3],
  ["நான்கு ஏக்கர்", 4],
  ["ஐந்து ஏக்கர்", 5],
];

const CROP_HINTS: Array<{ crop: string; terms: string[] }> = [
  { crop: "Paddy", terms: ["paddy", "rice", "நெல்"] },
  { crop: "Sugarcane", terms: ["sugarcane", "கரும்பு"] },
  { crop: "Groundnut", terms: ["groundnut", "peanut", "நிலக்கடலை"] },
  { crop: "Banana", terms: ["banana", "வாழை"] },
  { crop: "Coconut", terms: ["coconut", "தென்னை"] },
];

function detectDistrict(queryLower: string, fallbackDistrict: string): string {
  for (const [dist, words] of Object.entries(DISTRICT_ALIASES)) {
    if (words.some((w) => queryLower.includes(w))) return dist;
  }
  return fallbackDistrict;
}

function detectAcreage(queryLower: string): number {
  const numMatch = queryLower.match(/(\d+(?:\.\d+)?)\s*(?:acres?|acre|ஏக்கர்)/i);
  if (numMatch) {
    const val = Number(numMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 100) return val;
  }
  for (const [word, acres] of TAMIL_ACRE_WORDS) {
    if (queryLower.includes(word)) return acres;
  }
  return 2;
}

function detectCrop(queryLower: string): string {
  for (const entry of CROP_HINTS) {
    if (entry.terms.some((t) => queryLower.includes(t))) return entry.crop;
  }
  return "";
}

/**
 * Processes bilingual Tamil and English voice/text queries into verified local equipment recommendations and booking steps.
 */
export async function processFarmVoiceQuery(input: {
  query: string;
  language: "ta" | "en";
  district?: string;
}) {
  const q = input.query.trim();
  const qLower = q.toLowerCase();
  const detectedDistrict = detectDistrict(qLower, input.district || "Thanjavur");
  const detectedAcres = detectAcreage(qLower);
  const detectedCrop = detectCrop(qLower);
  const activeCoord = DISTRICT_COORDS[detectedDistrict] || DISTRICT_COORDS.Thanjavur;

  const rows = getCandidateEquipment({
    cropType: detectedCrop,
    activity: "",
    farmSizeAcres: detectedAcres,
    district: detectedDistrict,
  });

  const matchedTokens = KEYWORD_GROUPS.flatMap((grp) =>
    grp.terms.some((t) => qLower.includes(t)) ? grp.matchers : []
  );

  const ranked = rows
    .map((r) => {
      const dist = haversineKm(activeCoord.lat, activeCoord.lng, r.latitude, r.longitude);
      const hay =
        `${r.name} ${r.tamil_name} ${r.description} ${r.category_name} ${r.suitable_crops_json}`.toLowerCase();
      let rel = matchedTokens.reduce((score, tok) => (hay.includes(tok) ? score + 10 : score), 0);
      if (r.district.toLowerCase() === detectedDistrict.toLowerCase()) rel += 5;
      if (detectedCrop && hay.includes(detectedCrop.toLowerCase())) rel += 4;
      return { row: r, dist, rel };
    })
    .sort((a, b) => b.rel - a.rel || a.dist - b.dist);

  const topMatches = ranked.slice(0, 4).map(({ row, dist }) => ({
    id: row.id,
    name: row.name,
    tamil_name: row.tamil_name,
    category_name: row.category_name,
    district: row.district,
    town: row.town,
    distance_km: dist,
    price_per_hour: row.price_per_hour,
    price_per_day: row.price_per_day,
    image_url: row.image_url,
    is_available: Boolean(row.is_available),
  }));

  const isTamil = input.language === "ta" || /[\u0B80-\u0BFF]/.test(q);
  const topLead = topMatches[0];
  const estHrs = Math.max(2, Math.ceil(detectedAcres * 1.5));

  let replyText = isTamil
    ? `${detectedDistrict} பகுதிக்கு அருகில் (${detectedAcres} ஏக்கர்) உங்கள் தேவைக்கு ஏற்ற ${topMatches.length} இயந்திரங்கள் கிடைக்கின்றன. குறிப்பாக ${topLead ? `${topLead.tamil_name} (₹${topLead.price_per_hour}/மணி, மதிப்பீடு ~${estHrs} மணி, ${topLead.distance_km} கி.மீ)` : "பொருத்தமான இயந்திரம்"} நேரடியாக முன்பதிவு செய்ய தயாராக உள்ளது.`
    : `Found ${topMatches.length} verified agricultural machines near ${detectedDistrict} for ~${detectedAcres} acres. Top match: ${topLead ? `${topLead.name} at ₹${topLead.price_per_hour}/hr (~${estHrs} hrs est., ${topLead.distance_km} km away)` : "ready to book"}.`;

  let aiMode: "gemini" | "fallback" = "fallback";
  const aiReply = await callGemini({
    prompt: buildVoiceAssistantPrompt({
      query: q,
      isTamil,
      detectedDistrict,
      matches: topMatches.map((m) => ({
        name: m.name,
        tamil_name: m.tamil_name,
        district: m.district,
        distance_km: m.distance_km,
        price_per_hour_inr: m.price_per_hour,
        price_per_day_inr: m.price_per_day,
      })),
    }),
  });

  if (aiReply && aiReply.length >= 10) {
    replyText = aiReply.slice(0, 800);
    aiMode = "gemini";
  }

  return {
    ai_mode: aiMode,
    language: isTamil ? "ta" : "en",
    detected_district: detectedDistrict,
    detected_acres: detectedAcres,
    detected_crop: detectedCrop || null,
    reply: replyText,
    booking_steps: isTamil ? BOOKING_STEPS_TA : BOOKING_STEPS_EN,
    equipment: topMatches,
  };
}
