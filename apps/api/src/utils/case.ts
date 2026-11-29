const toCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

/** Deep snake_case -> camelCase for DB rows so the API speaks one convention. */
export function camelize<T = any>(value: any): T {
  if (Array.isArray(value)) return value.map((v) => camelize(v)) as any;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [toCamel(k), camelize(v)])) as any;
  }
  return value;
}

/** Postgres numeric comes back as number or string depending on driver; normalise. */
export const num = (v: unknown) => (v == null ? 0 : Number(v));

/** Escape a value for use inside a PostgREST ilike / or() filter. */
export const sanitizeSearch = (s: string) => s.replace(/[%,()*\\]/g, " ").trim().slice(0, 80);
