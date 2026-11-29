import { camelize } from "./case";

/** Success envelope. Keys are camelised so the API has one naming convention. */
export const ok = <T>(data: T, meta?: Record<string, unknown>) => ({ data: camelize<T>(data), ...(meta ? { meta } : {}) });

export function pageMeta(page: number, pageSize: number, total: number | null) {
  return { page, pageSize, total: total ?? 0, totalPages: Math.max(1, Math.ceil((total ?? 0) / pageSize)) };
}
export const range = (page: number, pageSize: number) => [(page - 1) * pageSize, page * pageSize - 1] as const;
