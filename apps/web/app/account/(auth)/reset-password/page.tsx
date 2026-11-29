"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui/primitives";
import { PasswordInput } from "@/components/auth/password-input";

/** Supabase redirects here with the recovery access token in the URL fragment. We use it once, as a Bearer token, to set the new password. */
export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const t = h.get("access_token");
    if (t) { setToken(t); history.replaceState(null, "", window.location.pathname); }
  }, []);
  if (done) return <div className="text-center"><h1 className="text-4xl">Password updated</h1><Link href="/account/login" className="link-underline mt-6 inline-block">Sign in</Link></div>;
  if (!token) return <div className="text-center"><h1 className="text-4xl">Link expired</h1><p className="mt-4 text-muted">This reset link is invalid or has expired.</p><Link href="/account/forgot-password" className="link-underline mt-6 inline-block">Request a new link</Link></div>;
  return (
    <>
      <h1 className="text-center text-4xl">Choose a new password</h1>
      <form className="mt-8 space-y-5" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try {
          const res = await fetch("/api/auth/update-password", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ password: pw }) });
          if (!res.ok) throw new Error((await res.json()).error?.message ?? "Could not update password");
          setDone(true);
        } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
      }}>
        <Field label="New password" hint="At least 8 characters."><PasswordInput required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Update password</Button>
      </form>
    </>
  );
}
