import { getErrorMessage } from "./formatters.ts";

// Authentication token is held strictly in JS module memory (never localStorage/sessionStorage).
let authToken: string | null = null;
const inFlightRequests = new Map<string, Promise<unknown>>();

/** Sets or clears the in-memory Bearer authentication token. */
export function setAuthToken(token: string | null): void {
  authToken = token;
}

/** Returns the active in-memory Bearer authentication token, if signed in. */
export function getAuthToken(): string | null {
  return authToken;
}

/** Structured HTTP API error preserving status code, machine code, and parsed response body. */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly data?: unknown;

  constructor(status: number, message: string, code?: string, data?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/** Fetch options extending standard RequestInit with in-flight request deduplication key. */
export interface ApiFetchOptions extends RequestInit {
  dedupeKey?: string;
}

/** Returns true when an error originates from an aborted Fetch request. */
export function isAbortError(err: unknown): boolean {
  return typeof err === "object" && err !== null && "name" in err && err.name === "AbortError";
}

function extractApiErrorPayload(data: unknown): { error?: string; code?: string } {
  if (typeof data !== "object" || data === null) return {};
  const record = data as Record<string, unknown>;
  return {
    error: typeof record.error === "string" ? record.error : undefined,
    code: typeof record.code === "string" ? record.code : undefined,
  };
}

/** Performs a JSON API request with automatic auth header attachment, deduplication, and error parsing. */
export async function apiFetch<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const { dedupeKey, ...fetchOptions } = options;

  if (dedupeKey && inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey) as Promise<T>;
  }

  const exec = async (): Promise<T> => {
    const headers = new Headers(fetchOptions.headers || {});
    if (authToken) {
      headers.set("Authorization", `Bearer ${authToken}`);
    }
    if (
      !(fetchOptions.body instanceof FormData) &&
      !headers.has("Content-Type") &&
      fetchOptions.body
    ) {
      headers.set("Content-Type", "application/json");
    }

    const res = await fetch(url, {
      ...fetchOptions,
      headers,
    });

    const data: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const payload = extractApiErrorPayload(data);
      throw new ApiError(
        res.status,
        payload.error || `Request failed (${res.status})`,
        payload.code,
        data
      );
    }
    return data as T;
  };

  if (!dedupeKey) {
    return exec();
  }

  const promise = exec().finally(() => {
    inFlightRequests.delete(dedupeKey);
  });
  inFlightRequests.set(dedupeKey, promise);
  return promise;
}

/** Runs an async mutation while resetting and capturing display-safe error messages. */
export async function runAsyncAction(
  setError: (msg: string) => void,
  fallbackMessage: string,
  task: () => Promise<void>
): Promise<boolean> {
  setError("");
  try {
    await task();
    return true;
  } catch (err) {
    setError(getErrorMessage(err, fallbackMessage));
    return false;
  }
}
