import { describe, expect, it } from "vitest";
import { loadEnv } from "./env";
import { buildApp } from "./app";
import { sniffImage } from "./routes/admin/products";
import { csvCell, toCsv } from "./utils/csv";
import { darajaPassword, darajaTimestamp } from "./services/mpesa";
import type { Db } from "./plugins/supabase";
import { hashPin, pinMatches, validatePinFormat } from "./services/pin";

const fakeJwt = (aal: string) => `h.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.s`;

const env = loadEnv({
  NODE_ENV: "test", SUPABASE_URL: "http://localhost:54321", SUPABASE_ANON_KEY: "anon-key-123456", SUPABASE_SERVICE_ROLE_KEY: "service-key-123456",
  WEB_ORIGIN: "http://localhost:3000", MPESA_CALLBACK_SECRET: "a-very-long-secret-value",
} as any);

/** Minimal stub DB: auth.getUser resolves tokens from a table, user_roles/profiles reads are canned. */
function stubDb(tokens: Record<string, { id: string; admin: boolean; cashier?: boolean }>, extra: Record<string, any[]> = {}): Db {
  const chain = (rows: any[]) => {
    const q: any = { select: () => q, eq: () => q, in: () => q, upsert: () => q, update: () => q, delete: () => q, insert: () => q, maybeSingle: async () => ({ data: rows[0] ?? null }), then: (r: any) => r({ data: rows }) };
    return q;
  };
  let currentToken = "";
  const admin: any = {
    auth: { admin: { signOut: async () => ({}) }, getUser: async (t: string) => { currentToken = t; const u = tokens[t]; return u ? { data: { user: { id: u.id, email: "x@y.z" } }, error: null } : { data: { user: null }, error: new Error("bad") }; } },
    from: (table: string) => {
      if (extra[table]) return chain(extra[table]);
      if (table === "user_roles") return chain(tokens[currentToken]?.admin ? [{ role: "admin" }] : tokens[currentToken]?.cashier ? [{ role: "cashier" }] : [{ role: "customer" }]);
      if (table === "profiles") return chain([{ is_active: true }]);
      return chain([]);
    },
  };
  return { admin, anon: () => admin };
}

describe("api security", () => {
  it("rejects unauthenticated admin access", async () => {
    const app = await buildApp(env, { db: stubDb({}) });
    const res = await app.inject({ method: "GET", url: "/api/admin/dashboard" });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("UNAUTHORIZED");
  });

  it("rejects customers on admin routes (403)", async () => {
    const app = await buildApp(env, { db: stubDb({ cust: { id: "u1", admin: false } }) });
    const res = await app.inject({ method: "GET", url: "/api/admin/dashboard", headers: { authorization: "Bearer cust" } });
    expect(res.statusCode).toBe(403);
  });

  it("POS requires staff: anonymous 401, customer 403", async () => {
    const app = await buildApp(env, { db: stubDb({ cust: { id: "u1", admin: false } }) });
    expect((await app.inject({ method: "GET", url: "/api/pos/catalog" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/api/pos/catalog", headers: { authorization: "Bearer cust" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/api/pos/sales/00000000-0000-0000-0000-000000000000/void", headers: { authorization: "Bearer cust" }, payload: { reason: "x" } })).statusCode).toBe(403);
  });

  it("blocks cookie-authenticated writes from foreign origins (CSRF)", async () => {
    const app = await buildApp(env, { db: stubDb({ cust: { id: "u1", admin: false } }) });
    const res = await app.inject({
      method: "PATCH", url: "/api/customers/me", headers: { cookie: "kv_at=cust", origin: "https://evil.example", "content-type": "application/json" }, payload: { fullName: "Mallory" },
    });
    expect(res.statusCode).toBe(403);
  });

  it("validates checkout payloads before touching the database", async () => {
    const app = await buildApp(env, { db: stubDb({}) });
    const res = await app.inject({ method: "POST", url: "/api/checkout", payload: { items: [] } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects M-PESA callbacks without the secret token", async () => {
    const app = await buildApp(env, { db: stubDb({}) });
    const res = await app.inject({ method: "POST", url: "/api/payments/mpesa/callback", payload: { Body: {} } });
    expect(res.statusCode).toBe(403);
    const wrong = await app.inject({ method: "POST", url: "/api/payments/mpesa/callback?s=nope", payload: { Body: {} } });
    expect(wrong.statusCode).toBe(403);
  });

  it("accepts a malformed callback with the right secret by acking without action", async () => {
    const app = await buildApp(env, { db: stubDb({}) });
    const res = await app.inject({ method: "POST", url: "/api/payments/mpesa/callback?s=a-very-long-secret-value", payload: { nope: true } });
    expect(res.statusCode).toBe(200);
  });

  it("returns a clear error when M-PESA isn't configured instead of faking success", async () => {
    const { MpesaClient } = await import("./services/mpesa");
    await expect(new MpesaClient(env).stkPush({ phone: "254712345678", amount: 10, accountRef: "x", description: "y" })).rejects.toMatchObject({ statusCode: 501 });
  });
});

describe("helpers", () => {
  it("sniffs real image types and rejects others", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))?.ext).toBe("jpg");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)></svg>................"))).toBeNull();
  });
  it("neutralises CSV formula injection", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(toCsv(["a"], [["x,y"]])).toBe('a\r\n"x,y"');
  });
  it("builds Daraja password and timestamp", () => {
    expect(darajaTimestamp(new Date(2026, 0, 2, 3, 4, 5))).toBe("20260102030405");
    expect(Buffer.from(darajaPassword("174379", "pk", "20260102030405"), "base64").toString()).toBe("174379pk20260102030405");
  });
});

describe("staff security", () => {
  it("staff without two-step verification are blocked from the till (403 MFA_REQUIRED)", async () => {
    const app = await buildApp(env, { db: stubDb({ cash: { id: "c1", admin: false, cashier: true } }) });
    const res = await app.inject({ method: "GET", url: "/api/pos/catalog", headers: { authorization: "Bearer cash" } });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe("MFA_REQUIRED");
  });

  it("a verified (aal2) cashier gets through", async () => {
    const t = fakeJwt("aal2");
    const app = await buildApp(env, { db: stubDb({ [t]: { id: "c1", admin: false, cashier: true } }) });
    const res = await app.inject({ method: "GET", url: "/api/pos/catalog", headers: { authorization: `Bearer ${t}` } });
    expect(res.statusCode).toBe(200);
  });

  it("an idle staff session is ended server-side (401 SESSION_EXPIRED)", async () => {
    const t = fakeJwt("aal2");
    const old = new Date(Date.now() - 3 * 3600_000).toISOString();
    const app = await buildApp(env, { db: stubDb({ [t]: { id: "c1", admin: false, cashier: true } }, { staff_activity: [{ last_seen: old }] }) });
    const res = await app.inject({ method: "GET", url: "/api/pos/catalog", headers: { authorization: `Bearer ${t}` } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe("SESSION_EXPIRED");
  });

  it("customers can never use the PIN endpoints", async () => {
    const app = await buildApp(env, { db: stubDb({ cust: { id: "u1", admin: false } }) });
    const res = await app.inject({ method: "POST", url: "/api/staff/pin/verify", headers: { authorization: "Bearer cust", "content-type": "application/json" }, payload: { pin: "4821" } });
    expect(res.statusCode).toBe(403);
  });

  it("PINs: weak ones are rejected, hashes verify, wrong PINs fail", () => {
    for (const bad of ["123", "1234567", "abcd", "0000", "1234", "4321", "2580", "999999"]) expect(validatePinFormat(bad)).not.toBeNull();
    expect(validatePinFormat("4821")).toBeNull();
    const { salt, hash } = hashPin("4821");
    expect(hash).not.toContain("4821");
    expect(pinMatches("4821", salt, hash)).toBe(true);
    expect(pinMatches("4822", salt, hash)).toBe(false);
  });
});
