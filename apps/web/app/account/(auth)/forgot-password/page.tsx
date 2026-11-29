"use client";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button, Field, Input } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  if (sent) return <div className="text-center"><h1 className="text-4xl">Check your email</h1><p className="mt-4 text-muted">If an account exists for {email}, we've sent a link to reset your password.</p><Link href="/account/login" className="link-underline mt-6 inline-block">Back to sign in</Link></div>;
  return (
    <>
      <h1 className="text-center text-4xl">Reset password</h1>
      <p className="mt-3 text-center text-sm text-muted">Enter your email and we'll send you a reset link.</p>
      <form className="mt-8 space-y-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/auth/forgot-password", { method: "POST", json: { email } }); setSent(true); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}>
        <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
      </form>
    </>
  );
}
