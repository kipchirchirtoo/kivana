"use client";
import { useEffect, useState } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Touch-friendly PIN entry (4-6 digits). `onSubmit` returns an error string to show (and shake), or nothing on success.
 * Also accepts a physical keyboard: digits, Backspace, Enter.
 */
export function PinPad({ title, subtitle, submitLabel = "Unlock", onSubmit, extra }: { title: string; subtitle?: string; submitLabel?: string; onSubmit: (pin: string) => Promise<string | void>; extra?: React.ReactNode }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const submit = async (p = pin) => {
    if (p.length < 4 || busy) return;
    setBusy(true); setErr("");
    const e = await onSubmit(p);
    setBusy(false);
    if (e) { setErr(e); setPin(""); setShake(true); setTimeout(() => setShake(false), 400); }
  };
  const press = (d: string) => { if (busy) return; setErr(""); setPin((p) => (p.length < 6 ? p + d : p)); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else if (e.key === "Enter") submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  return (
    <div className="mx-auto w-full max-w-[320px] text-center">
      <h2 className="font-serif text-[32px] font-light leading-tight">{title}</h2>
      {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
      <div className={cn("my-6 flex h-6 items-center justify-center gap-3", shake && "animate-[shake_.4s]")} aria-live="polite" aria-label={`${pin.length} digits entered`}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => <span key={i} className={cn("h-3.5 w-3.5 rounded-full border-2 transition", i < pin.length ? "border-brand bg-brand" : "border-line")} />)}
      </div>
      <p role="alert" className="mb-3 h-5 text-[13px] text-red-700">{err}</p>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-16 rounded-full border border-line bg-white text-[24px] font-light shadow-shallow transition active:scale-95 active:bg-surface">{d}</button>
        ))}
        <button onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete" className="flex h-16 items-center justify-center rounded-full text-muted active:scale-95"><Delete className="h-6 w-6" /></button>
        <button onClick={() => press("0")} className="h-16 rounded-full border border-line bg-white text-[24px] font-light shadow-shallow transition active:scale-95 active:bg-surface">0</button>
        <button onClick={() => submit()} disabled={pin.length < 4 || busy} className="h-16 rounded-full bg-brand text-[13px] font-medium text-white transition active:scale-95 disabled:opacity-40">{busy ? "…" : submitLabel}</button>
      </div>
      {extra && <div className="mt-6">{extra}</div>}
    </div>
  );
}
