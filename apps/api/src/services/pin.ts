import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { badRequest, AppError } from "../utils/errors";

export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCK_MINUTES = 15;

/** 4-6 digits; rejects the guessable ones (0000, 1111, 1234, 4321, 2580...). */
export function validatePinFormat(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) return "Your PIN must be 4 to 6 digits.";
  if (/^(\d)\1+$/.test(pin)) return "Choose a PIN that isn't all the same digit.";
  const ds = [...pin].map(Number);
  const step = ds[1] - ds[0];
  if ((step === 1 || step === -1) && ds.every((d, i) => i === 0 || d - ds[i - 1] === step)) return "Choose a PIN that isn't a simple sequence like 1234.";
  if (["2580", "1357", "2468", "1212", "6969"].includes(pin)) return "That PIN is too easy to guess. Choose another.";
  return null;
}

export const hashPin = (pin: string, salt = randomBytes(16).toString("hex")) => ({ salt, hash: scryptSync(pin, salt, 32).toString("hex") });

export function pinMatches(pin: string, salt: string, hash: string) {
  const a = Buffer.from(scryptSync(pin, salt, 32).toString("hex")), b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const hasPin = async (db: SupabaseClient, userId: string) =>
  !!(await db.from("staff_pins").select("user_id").eq("user_id", userId).maybeSingle()).data;

export async function setPin(db: SupabaseClient, userId: string, pin: string) {
  const bad = validatePinFormat(pin);
  if (bad) throw badRequest(bad);
  const { salt, hash } = hashPin(pin);
  const { error } = await db.from("staff_pins").upsert({ user_id: userId, pin_hash: hash, pin_salt: salt, failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/**
 * Verifies a PIN with brute-force protection: after MAX_PIN_ATTEMPTS wrong tries the PIN is locked for
 * PIN_LOCK_MINUTES and the caller is told to sign the user out and require their password again.
 */
export async function verifyPin(db: SupabaseClient, userId: string, pin: string): Promise<{ ok: true } | { ok: false; locked: boolean; attemptsLeft: number }> {
  const { data: row } = await db.from("staff_pins").select("*").eq("user_id", userId).maybeSingle();
  if (!row) throw new AppError(409, "NO_PIN", "You haven't set a PIN yet.");
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) return { ok: false, locked: true, attemptsLeft: 0 };
  if (/^\d{4,6}$/.test(pin) && pinMatches(pin, row.pin_salt, row.pin_hash)) {
    if (row.failed_attempts) await db.from("staff_pins").update({ failed_attempts: 0, locked_until: null }).eq("user_id", userId);
    return { ok: true };
  }
  const attempts = (row.failed_attempts ?? 0) + 1;
  const locked = attempts >= MAX_PIN_ATTEMPTS;
  await db.from("staff_pins").update({
    failed_attempts: locked ? 0 : attempts,
    locked_until: locked ? new Date(Date.now() + PIN_LOCK_MINUTES * 60_000).toISOString() : null,
  }).eq("user_id", userId);
  return { ok: false, locked, attemptsLeft: locked ? 0 : MAX_PIN_ATTEMPTS - attempts };
}
