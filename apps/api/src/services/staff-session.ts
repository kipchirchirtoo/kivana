import type { SupabaseClient } from "@supabase/supabase-js";

const TOUCH_EVERY_MS = 30_000;

/** Ids of everyone with a back-office role (admin or cashier). They are staff, not customers. */
export async function staffIds(db: SupabaseClient): Promise<string[]> {
  const { data } = await db.from("user_roles").select("user_id").in("role", ["admin", "cashier"]);
  return [...new Set((data ?? []).map((r: { user_id: string }) => r.user_id))];
}

/** PostgREST filter value for "not in this list". */
export const notIn = (ids: string[]) => `(${ids.join(",")})`;

/** True if the staff member has been inactive for longer than the allowed idle time. No record yet means fresh sign-in. */
export async function staffIdleExpired(db: SupabaseClient, userId: string, idleMinutes: number): Promise<boolean> {
  const { data } = await db.from("staff_activity").select("last_seen").eq("user_id", userId).maybeSingle();
  if (!data?.last_seen) return false;
  return Date.now() - new Date(data.last_seen).getTime() > idleMinutes * 60_000;
}

/** Record activity (throttled to once per 30s per call site by the caller passing the previous value, or just cheap upsert). */
export async function touchStaff(db: SupabaseClient, userId: string, force = false) {
  if (!force) {
    const { data } = await db.from("staff_activity").select("last_seen").eq("user_id", userId).maybeSingle();
    if (data?.last_seen && Date.now() - new Date(data.last_seen).getTime() < TOUCH_EVERY_MS) return;
  }
  await db.from("staff_activity").upsert({ user_id: userId, last_seen: new Date().toISOString() });
}

export async function endStaffSession(db: SupabaseClient, userId: string, accessToken?: string) {
  await db.from("staff_activity").delete().eq("user_id", userId);
  if (accessToken) await db.auth.admin.signOut(accessToken, "global").catch(() => undefined);
}
