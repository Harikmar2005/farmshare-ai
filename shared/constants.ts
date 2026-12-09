export const TAMIL_NADU_DISTRICTS = [
  "Thanjavur",
  "Trichy",
  "Madurai",
  "Coimbatore",
  "Salem",
  "Erode",
  "Chennai",
] as const;

export const MARKETPLACE_DISTRICTS = ["All", ...TAMIL_NADU_DISTRICTS] as const;

export const USER_ROLES = ["farmer", "owner", "admin"] as const;

export const BOOKING_STATUSES = [
  "Pending",
  "Accepted",
  "Rejected",
  "Completed",
  "Cancelled",
] as const;

export const EQUIPMENT_CONDITIONS = ["Excellent", "Good", "Fair"] as const;

export const EQUIPMENT_STATUSES = ["active", "paused", "flagged"] as const;

export const FULFILLMENT_OPTIONS = ["Pickup", "Delivery"] as const;

export const INTENDED_USE_OPTIONS = [
  "Land preparation",
  "Sowing",
  "Irrigation",
  "Spraying",
  "Harvesting",
  "Transport",
  "Other",
] as const;

export const INTENDED_USE_ITEMS: ReadonlyArray<{
  value: (typeof INTENDED_USE_OPTIONS)[number];
  en: string;
  ta: string;
  label: string;
}> = [
  {
    value: "Land preparation",
    en: "Land preparation",
    ta: "நிலம் தயாரிப்பு",
    label: "Land preparation / நிலம் தயாரிப்பு",
  },
  { value: "Sowing", en: "Sowing", ta: "விதைப்பு", label: "Sowing / விதைப்பு" },
  {
    value: "Irrigation",
    en: "Irrigation",
    ta: "நீர்ப்பாசனம்",
    label: "Irrigation / நீர்ப்பாசனம்",
  },
  {
    value: "Spraying",
    en: "Spraying",
    ta: "மருந்து தெளிப்பு",
    label: "Spraying / மருந்து தெளிப்பு",
  },
  { value: "Harvesting", en: "Harvesting", ta: "அறுவடை", label: "Harvesting / அறுவடை" },
  {
    value: "Transport",
    en: "Transport",
    ta: "போக்குவரத்து",
    label: "Transport / போக்குவரத்து",
  },
  { value: "Other", en: "Other", ta: "பிற", label: "Other / பிற" },
];

export const PAGINATION_DEFAULT_LIMIT = 12;
export const PAGINATION_MAX_LIMIT = 48;
export const MAP_VIEW_LIMIT = 50;

export const CACHE_CATEGORIES_TTL_MS = 60_000;
export const CACHE_EQUIPMENT_TTL_MS = 60_000;
export const CACHE_WEATHER_TTL_MS = 15 * 60_000;
export const CACHE_MAX_ENTRIES = 100;

export const AI_DEFAULT_MODEL = "gemini-4-hydrogen";
export const AI_DEFAULT_TIMEOUT_MS = 8000;

export const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
export const LOCKOUT_MAX_FAILURES = 10;
export const JWT_DEFAULT_EXPIRY = "1d";

export const GROUP_BOOKING_STATUSES = [
  "Open",
  "Ready",
  "Confirmed",
  "Cancelled",
  "Expired",
] as const;

export const GROUP_PARTICIPANT_STATUSES = ["Invited", "Accepted", "Declined", "Cancelled"] as const;

export const DISPUTE_STATUSES = ["open", "investigating", "resolved", "dismissed"] as const;

export const DISPUTE_CATEGORIES = [
  "Equipment condition",
  "Billing / pricing mismatch",
  "Late arrival / no-show",
  "Operator / safety concern",
  "Other",
] as const;

export const DOC_VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"] as const;
