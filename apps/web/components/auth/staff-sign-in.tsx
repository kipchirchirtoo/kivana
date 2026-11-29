"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Copy, Eye, EyeOff, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { SITE_URL } from "@/lib/utils";

const COPY = {
  admin: {
    eyebrow: "Kivana Admin",
    title: ["Welcome", "back"],
    sub: "Sign in to manage products, stock, orders and reports.",
    panelTitle: ["Run Kivana,", "beautifully."],
    points: ["Products, stock and orders in one place", "Live sales and in-store reports", "Role-based access for your team"],
  },
  pos: {
    eyebrow: "Kivana Point of Sale",
    title: ["Open the", "till"],
    sub: "Sign in with your staff account to start selling.",
    panelTitle: ["Sell in store,", "effortlessly."],
    points: ["Scan, search and charge in seconds", "Cash, M-PESA and card", "Stock updates the moment you sell"],
  },
} as const;

export const TIMEOUT_FLAG = "kivana-staff-timeout";

const inputCls = "h-12 w-full rounded-[8px] border border-line bg-white px-4 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";
const btnCls = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-brand font-sans text-[14px] font-medium text-white transition hover:opacity-90 disabled:opacity-50";
const Spinner = () => <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />;
const Err = ({ children }: { children: React.ReactNode }) => <div role="alert" className="flex items-start gap-3 rounded-[8px] border border-red-200 bg-red-50 p-3 text-[13px] text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{children}</div>;

/** Dedicated back-office sign-in (admin and POS): password, then two-step verification. No public sign-up, no storefront chrome. */
export function StaffSignIn({ area }: { area: "admin" | "pos" }) {
  const c = COPY[area];
  const qc = useQueryClient();
  const { data: me } = useMe();
  const needsMfa = !!me && me.isStaff && !!me.mfaRequired && me.aal !== "aal2";
  const step: "password" | "enroll" | "code" = !me || !needsMfa ? "password" : me.mfaEnrolled ? "code" : "enroll";

  const [notice, setNotice] = useState("");
  useEffect(() => {
    try { if (sessionStorage.getItem(TIMEOUT_FLAG)) { setNotice("You were signed out after a period of inactivity."); sessionStorage.removeItem(TIMEOUT_FLAG); } } catch { /* storage blocked */ }
  }, []);

  const signOut = async () => { await api("/auth/logout", { method: "POST" }).catch(() => undefined); qc.invalidateQueries({ queryKey: ["me"] }); };

  return (
    <main className="grid min-h-[100dvh] bg-ivory lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-night text-white lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(123,92,196,0.55),transparent_55%),radial-gradient(ellipse_at_90%_90%,rgba(228,96,143,0.28),transparent_50%)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="Kivana Skincare" className="relative h-14 w-auto self-start" />
        <div className="relative">
          <h2 className="font-serif text-[64px] font-light leading-[1.02] tracking-[-0.02em] !text-white xl:text-[76px]">{c.panelTitle[0]}<br /><em className="!text-white">{c.panelTitle[1]}</em></h2>
          <ul className="mt-10 space-y-3 text-[15px] text-white/80">
            {c.points.map((p) => <li key={p} className="flex items-center gap-3"><span className="h-1.5 w-1.5 rounded-full bg-lilac" />{p}</li>)}
          </ul>
        </div>
        <p className="relative text-[12px] text-white/50">Kivana Care · Nairobi, Kenya</p>
      </aside>

      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[400px] animate-fade-up">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Kivana Skincare" className="mb-10 h-12 w-auto lg:hidden" />
          <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-brand-deep"><Lock className="h-3 w-3" />{c.eyebrow}</p>

          {step === "password" && <PasswordStep c={c} notice={notice} />}
          {step === "enroll" && <EnrollStep onSignOut={signOut} />}
          {step === "code" && <CodeStep onSignOut={signOut} email={me?.email ?? ""} />}

          <div className="mt-8 flex items-start gap-3 rounded-[12px] bg-surface p-4 text-[12px] leading-[18px] text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <p>Authorised staff only. Two-step verification, automatic sign-out and role-based access protect this system, and sensitive actions are recorded in an audit log. Never share your password, code or PIN.</p>
          </div>
          <p className="mt-6 text-center text-[12px] text-muted"><a href={SITE_URL} className="underline-offset-4 hover:underline">← Back to the Kivana store</a></p>
        </div>
      </section>
    </main>
  );
}

function PasswordStep({ c, notice }: { c: (typeof COPY)["admin"] | (typeof COPY)["pos"]; notice: string }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Browsers can autofill without firing change events, so read the real values from the inputs.
    const em = (emailRef.current?.value ?? email).trim(), pw = pwRef.current?.value ?? password;
    setBusy(true); setError("");
    try {
      await api("/auth/login", { method: "POST", json: { email: em, password: pw } });
      await qc.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(status === 429 ? "Too many attempts. Please wait a minute and try again." : status === 401 ? "That email or password is incorrect." : (err as Error).message);
      setPassword("");
      if (pwRef.current) pwRef.current.value = "";
    } finally { setBusy(false); }
  };

  return (
    <>
      <h1 className="mt-5 font-serif text-[44px] font-light leading-[1.02] tracking-[-0.02em] md:text-[52px]">{c.title[0]} <em>{c.title[1]}</em></h1>
      <p className="mt-3 text-[15px] leading-[24px] text-muted">{c.sub}</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        {notice && <div role="status" className="flex items-start gap-3 rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900"><Lock className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}
        {error && <Err>{error}</Err>}
        <div className="space-y-1.5">
          <label htmlFor="staff-email" className="block text-[12px] font-medium tracking-[0.12px]">Work email</label>
          <input ref={emailRef} id="staff-email" type="email" required autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="staff-password" className="block text-[12px] font-medium tracking-[0.12px]">Password</label>
            <Link href="/account/forgot-password" className="text-[12px] text-muted underline-offset-4 hover:text-cocoa hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <input ref={pwRef} id="staff-password" type={show ? "text" : "password"} required autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))} onBlur={() => setCaps(false)} className={`${inputCls} pr-12`} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:text-cocoa">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {caps && <p className="text-[12px] text-amber-700">Caps Lock is on.</p>}
        </div>
        <button type="submit" disabled={busy} className={btnCls}>{busy ? <Spinner /> : <Lock className="h-4 w-4" />}{busy ? "Signing in…" : "Sign in securely"}</button>
      </form>
    </>
  );
}

/** Six-digit code field that submits itself when complete. */
function CodeInput({ onComplete, busy, error }: { onComplete: (code: string) => void; busy: boolean; error: string }) {
  const [v, setV] = useState("");
  return (
    <div className="space-y-3">
      {error && <Err>{error}</Err>}
      <input value={v} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label="6-digit code" placeholder="••••••" disabled={busy}
        onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 6); setV(d); if (d.length === 6) { onComplete(d); setV(""); } }}
        className={`${inputCls} text-center font-mono text-[28px] tracking-[0.5em]`} />
      {busy && <p className="flex items-center justify-center gap-2 text-[13px] text-muted"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand/30 border-t-brand" />Verifying…</p>}
    </div>
  );
}

function CodeStep({ onSignOut, email }: { onSignOut: () => void; email: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const verify = async (code: string) => {
    setBusy(true); setError("");
    try { await api("/auth/mfa/verify", { method: "POST", json: { code } }); await qc.invalidateQueries({ queryKey: ["me"] }); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <h1 className="mt-5 font-serif text-[44px] font-light leading-[1.02] tracking-[-0.02em] md:text-[52px]">Two-step <em>check</em></h1>
      <p className="mt-3 flex items-start gap-2 text-[15px] leading-[24px] text-muted"><Smartphone className="mt-1 h-4 w-4 shrink-0" />Open your authenticator app and enter the 6-digit code for Kivana{email ? ` (${email})` : ""}.</p>
      <div className="mt-8"><CodeInput onComplete={verify} busy={busy} error={error} /></div>
      <button onClick={onSignOut} className="mt-6 text-[13px] text-muted underline-offset-4 hover:text-cocoa hover:underline">Use a different account</button>
      <p className="mt-2 text-[12px] text-muted">Lost your phone? Ask an administrator to reset your two-step verification.</p>
    </>
  );
}

function EnrollStep({ onSignOut }: { onSignOut: () => void }) {
  const qc = useQueryClient();
  const [setup, setSetup] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    api<{ factorId: string; qrCode: string; secret: string }>("/auth/mfa/enroll", { method: "POST" })
      .then((r) => setSetup(r.data)).catch((e) => setError((e as Error).message));
  }, []);
  const verify = async (code: string) => {
    if (!setup) return;
    setBusy(true); setError("");
    try { await api("/auth/mfa/verify", { method: "POST", json: { code, factorId: setup.factorId } }); toast.success("Two-step verification is on."); await qc.invalidateQueries({ queryKey: ["me"] }); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <h1 className="mt-5 font-serif text-[40px] font-light leading-[1.02] tracking-[-0.02em] md:text-[46px]">Secure your <em>account</em></h1>
      <p className="mt-3 text-[15px] leading-[24px] text-muted">Staff accounts need two-step verification. This takes about a minute and you only do it once.</p>
      <ol className="mt-6 space-y-5 text-[14px] leading-[22px]">
        <li><span className="font-mono text-brand">1.</span> Install an authenticator app (Google Authenticator, Microsoft Authenticator or Authy) on your phone.</li>
        <li>
          <span className="font-mono text-brand">2.</span> Scan this QR code with the app.
          <div className="mt-3 flex min-h-[176px] items-center justify-center rounded-[12px] border border-line bg-white p-3">
            {setup ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={setup.qrCode} alt="Scan with your authenticator app" className="h-40 w-40" /> : !error ? <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand/30 border-t-brand" /> : null}
          </div>
          {setup && (
            <button type="button" onClick={() => { navigator.clipboard?.writeText(setup.secret); toast.success("Key copied"); }} className="mt-2 inline-flex items-center gap-2 text-[12px] text-muted hover:text-cocoa">
              <Copy className="h-3.5 w-3.5" />Can't scan? Copy the setup key
            </button>
          )}
        </li>
        <li><span className="font-mono text-brand">3.</span> Enter the 6-digit code the app shows.<div className="mt-3"><CodeInput onComplete={verify} busy={busy} error={error} /></div></li>
      </ol>
      <button onClick={onSignOut} className="mt-6 text-[13px] text-muted underline-offset-4 hover:text-cocoa hover:underline">Sign out</button>
    </>
  );
}
