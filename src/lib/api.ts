// Authentication token is held strictly in JS module memory (never localStorage/sessionStorage).
let authToken: string | null = null;
const inFlightRequests = new Map<string, Promise<unknown>>();

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export interface ApiFetchOptions extends RequestInit {
  dedupeKey?: string;
}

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
      throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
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
