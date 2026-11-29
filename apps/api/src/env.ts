import { z } from "zod";

const bool = z.enum(["true", "false"]).default("false").transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  API_PUBLIC_URL: z.string().url().default("http://localhost:4000"),
  WEB_ORIGIN: z.string().default("http://localhost:3000"), // comma separated allowed origins
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  COOKIE_SECURE: bool,
  // Staff security
  REQUIRE_STAFF_MFA: z.enum(["true", "false"]).default("true").transform((v) => v === "true"), // TOTP two-step verification for admin/cashier accounts
  STAFF_IDLE_MINUTES: z.coerce.number().int().min(1).max(480).default(30),     // server-side auto sign-out for staff

  // M-PESA (Daraja)
  MPESA_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  MPESA_CONSUMER_KEY: z.string().optional(),
  MPESA_CONSUMER_SECRET: z.string().optional(),
  MPESA_SHORTCODE: z.string().optional(),
  MPESA_PASSKEY: z.string().optional(),
  MPESA_CALLBACK_URL: z.string().url().optional(),   // public HTTPS URL of POST /api/payments/mpesa/callback
  MPESA_CALLBACK_SECRET: z.string().min(16).optional(), // appended as ?s=... to the callback URL

  // Card (Flutterwave hosted checkout)
  FLW_SECRET_KEY: z.string().optional(),
  FLW_SECRET_HASH: z.string().optional(),             // webhook verif-hash value you configure in dashboard
  CARD_REDIRECT_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // A blank `KEY=` line in .env means "not set", not an empty value.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\nSee .env.example`);
  }
  return parsed.data;
}

export const mpesaConfigured = (e: Env) =>
  Boolean(e.MPESA_CONSUMER_KEY && e.MPESA_CONSUMER_SECRET && e.MPESA_SHORTCODE && e.MPESA_PASSKEY && e.MPESA_CALLBACK_URL && e.MPESA_CALLBACK_SECRET);
export const cardConfigured = (e: Env) => Boolean(e.FLW_SECRET_KEY && e.FLW_SECRET_HASH && e.CARD_REDIRECT_URL);
