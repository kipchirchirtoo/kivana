import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hashPin, MAX_PIN_ATTEMPTS, setPin, verifyPin } from "./services/pin";

/** Tiny in-memory stand-in for the staff_pins table. */
function fakeDb() {
  let row: any = null;
  const db: any = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }),
      upsert: async (r: any) => { row = { ...r }; return { error: null }; },
      update: (patch: any) => ({ eq: async () => { row = { ...row, ...patch }; return { error: null }; } }),
    }),
  };
  return { db: db as SupabaseClient, get row() { return row; } };
}

describe("PIN lockout", () => {
  it("accepts the right PIN and resets the counter", async () => {
    const f = fakeDb();
    await setPin(f.db, "u1", "4821");
    expect(await verifyPin(f.db, "u1", "0000")).toMatchObject({ ok: false, locked: false, attemptsLeft: MAX_PIN_ATTEMPTS - 1 });
    expect(await verifyPin(f.db, "u1", "4821")).toEqual({ ok: true });
    expect(f.row.failed_attempts).toBe(0);
  });

  it("locks after the maximum wrong attempts, even for the correct PIN", async () => {
    const f = fakeDb();
    await setPin(f.db, "u1", "4821");
    let last: any;
    for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) last = await verifyPin(f.db, "u1", "9999");
    expect(last).toMatchObject({ ok: false, locked: true });
    expect(new Date(f.row.locked_until).getTime()).toBeGreaterThan(Date.now());
    expect(await verifyPin(f.db, "u1", "4821")).toMatchObject({ ok: false, locked: true });
  });

  it("refuses to store weak PINs and never stores the PIN itself", async () => {
    const f = fakeDb();
    await expect(setPin(f.db, "u1", "1234")).rejects.toThrow();
    await setPin(f.db, "u1", "4821");
    expect(JSON.stringify(f.row)).not.toContain("4821");
    expect(hashPin("4821", f.row.pin_salt).hash).toBe(f.row.pin_hash);
  });
});
