export const API_BASE_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL || "http://localhost:8000";

export const JWT_STORAGE_KEY = "iitm_placement_jwt";
const LEGACY_TOKEN_KEYS = ["iitm_os_access_token", "access_token"];

export function getAccessToken(): string | null {
  try {
    const token = window.localStorage.getItem(JWT_STORAGE_KEY);
    if (token && token.trim()) return token.trim();
    for (const legacyKey of LEGACY_TOKEN_KEYS) {
      const legacy = window.localStorage.getItem(legacyKey);
      if (legacy && legacy.trim()) {
        window.localStorage.setItem(JWT_STORAGE_KEY, legacy.trim());
        window.localStorage.removeItem(legacyKey);
        return legacy.trim();
      }
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

export function setAccessToken(token: string | null): void {
  try {
    for (const legacyKey of LEGACY_TOKEN_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
    if (token && token.trim()) {
      window.localStorage.setItem(JWT_STORAGE_KEY, token.trim());
    } else {
      window.localStorage.removeItem(JWT_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export function clearAccessToken(): void {
  setAccessToken(null);
}

/** The server's reason for refusing a request, as text that can be shown on the page. */
export async function apiErrorText(
  res: Response,
  fallback: string,
): Promise<string> {
  const detail = (await res.json().catch(() => null))?.detail;
  if (typeof detail === "string") return detail.replace(/^BRULE-\d+:\s*/, "");
  if (Array.isArray(detail)) {
    const first = detail[0];
    const field = String(first?.loc?.at(-1) ?? "").replace(/_/g, " ");
    return first?.msg ? `${field}: ${first.msg}` : fallback;
  }
  if (Array.isArray(detail?.reasons) && detail.reasons.length > 0) {
    return detail.reasons
      .map((r: string) => r.replace(/^BRULE-\d+:\s*/, ""))
      .join(" ");
  }
  return fallback;
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  const url =
    input.startsWith("http://") || input.startsWith("https://")
      ? input
      : `${API_BASE_URL}${input.startsWith("/") ? "" : "/"}${input}`;

  const headers = new Headers(init.headers || {});
  const token = getAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  return response;
}
