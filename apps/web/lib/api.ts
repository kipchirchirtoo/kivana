export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: any) { super(message); }
}

export interface Envelope<T> { data: T; meta?: { page: number; pageSize: number; total: number; totalPages: number } }

async function parse<T>(res: Response): Promise<Envelope<T>> {
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
  if (!res.ok) {
    const e = json?.error;
    if (typeof window !== "undefined" && (e?.code === "SESSION_EXPIRED" || e?.code === "MFA_REQUIRED")) {
      try { if (e.code === "SESSION_EXPIRED") sessionStorage.setItem("kivana-staff-timeout", "1"); } catch { /* storage blocked */ }
      window.dispatchEvent(new Event("kivana:auth-changed"));
    }
    throw new ApiError(res.status, e?.code ?? "ERROR", e?.message ?? "Something went wrong. Please try again.", e?.details);
  }
  return json as Envelope<T>;
}

/** Browser: same-origin /api (proxied to Fastify by next.config rewrites). */
export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Envelope<T>> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (res.status === 401 && !path.startsWith("/auth/")) {
    // Try one silent refresh, then replay.
    const r = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
    if (r.ok) {
      const retry = await fetch(`/api${path}`, {
        credentials: "same-origin", ...rest,
        headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
        body: json !== undefined ? JSON.stringify(json) : rest.body,
      });
      return parse<T>(retry);
    }
  }
  return parse<T>(res);
}

export const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
};

/**
 * Absolute URL of an API route for server-side calls. API_INTERNAL_URL is either set by hand (local dev,
 * other hosts) or injected by Vercel's service binding (an absolute base URL, trailing slash not guaranteed).
 * The API mounts all routes under /api, so we always append "api/...".
 */
export function apiUrl(path: string) {
  const raw = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
  return new URL(`api${path}`, raw.endsWith("/") ? raw : `${raw}/`).toString();
}

/** Server components: talk to Fastify directly. Returns null if the API is unreachable so pages can render a friendly state. */
export async function serverApi<T = any>(path: string, revalidate = 30): Promise<Envelope<T> | null> {
  try {
    const res = await fetch(apiUrl(path), { next: { revalidate }, signal: AbortSignal.timeout(4000) });
    if (res.status === 404) return null;
    return await parse<T>(res);
  } catch {
    return null;
  }
}
