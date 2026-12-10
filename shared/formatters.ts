const MS_PER_DAY = 86_400_000;

const STATUS_TA_MAP: Record<string, string> = {
  Pending: "நிலுவையில்",
  Accepted: "ஏற்கப்பட்டது",
  Rejected: "நிராகரிக்கப்பட்டது",
  Completed: "முடிந்தது",
  Cancelled: "ரத்து",
};

/** Formats a numeric INR amount with Indian digit grouping. */
export function formatInr(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return `₹${safeAmount.toLocaleString("en-IN")}`;
}

/** Formats a phone string into a sanitized tel: link target. */
export function formatPhoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

/** Masks the middle digits of a phone number for privacy-safe UI display. */
export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length < 6) return "••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-2)}`;
}

/** Returns an ISO calendar date string (YYYY-MM-DD) for today in UTC. */
export function getTodayIso(nowMs = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** Returns tomorrow's ISO calendar date string (YYYY-MM-DD). */
export function getTomorrowIso(nowMs = Date.now()): string {
  return new Date(nowMs + MS_PER_DAY).toISOString().slice(0, 10);
}

/** Adds whole days to a YYYY-MM-DD date string or timestamp and returns YYYY-MM-DD. */
export function addDaysIso(baseDate: string | number, offsetDays: number): string {
  const originMs = typeof baseDate === "number" ? baseDate : Date.parse(`${baseDate}T00:00:00Z`);
  if (!Number.isFinite(originMs)) return getTodayIso();
  return new Date(originMs + offsetDays * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Parses a JSON-encoded string array safely, falling back to an empty array. */
export function parseJsonStringArray(raw: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/** Parses a JSON-encoded key-value object safely, falling back to an empty object. */
export function parseJsonRecord(raw: string | null | undefined): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Parses a JSON-encoded string-to-string dictionary safely, falling back to an empty object. */
export function parseJsonStringRecord(raw: string | null | undefined): Record<string, string> {
  const record = parseJsonRecord(raw);
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (typeof value === "number" || typeof value === "boolean") {
      result[key] = String(value);
    }
  }
  return result;
}

/** Extracts a safe display message from an unknown thrown value. */
export function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message.trim() ? err.message : fallback;
}

/** Returns either the English booking status or a bilingual English/Tamil label. */
export function formatBookingStatus(status: string, lang: "en" | "ta" = "en"): string {
  if (lang === "ta" && STATUS_TA_MAP[status]) {
    return `${status} (${STATUS_TA_MAP[status]})`;
  }
  return status;
}
