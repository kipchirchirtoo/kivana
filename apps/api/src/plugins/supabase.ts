import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "../env";

export interface Db {
  /** Service-role client. Server only. Bypasses RLS: every route must authorise explicitly. */
  admin: SupabaseClient;
  /** Fresh anon client for auth flows (sign in / reset password). */
  anon: () => SupabaseClient;
}

const isPlaceholder = (k: string) => /^your-|^sb_publishable_\.\.\.$/i.test(k) || k.length < 20;

export function createDb(env: Env): Db {
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  let anonKey = env.SUPABASE_ANON_KEY;
  if (isPlaceholder(anonKey)) {
    if (env.NODE_ENV === "production") throw new Error("SUPABASE_ANON_KEY is not set. Paste your project's publishable (anon) key into the environment.");
    // Local development only: until the publishable key is added, run sign-in server-side with the secret key.
    console.warn("[kivana] SUPABASE_ANON_KEY is a placeholder. Using the secret key for sign-in in development only. Set the publishable key before deploying.");
    anonKey = env.SUPABASE_SERVICE_ROLE_KEY;
  }
  return {
    admin: createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts),
    anon: () => createClient(env.SUPABASE_URL, anonKey, opts),
  };
}
