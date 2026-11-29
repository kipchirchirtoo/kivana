"use client";
import { useState } from "react";
import { Check, Tag, X } from "lucide-react";
import { usePublicSettings } from "@/hooks/use-api";
import { cn, formatKES } from "@/lib/utils";

/** Free-delivery progress, driven by the real threshold in store settings. Hidden when none is set. */
export function FreeShipBar({ subtotal, className }: { subtotal: number; className?: string }) {
  const { data: s } = usePublicSettings();
  const free = s?.shipping.freeThreshold ?? null;
  if (!free) return null;
  const left = Math.max(0, free - subtotal);
  return (
    <div className={cn("rounded-[12px] bg-surface p-4", className)}>
      <p className="text-[14px]">{left > 0 ? <>You're <strong className="font-semibold">{formatKES(left)}</strong> away from free delivery</> : <strong className="font-semibold text-brand-deep">You've unlocked free delivery</strong>}</p>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white"><div className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-brand to-rose transition-all duration-700 ease-phia" style={{ width: `${Math.min(100, (subtotal / free) * 100)}%` }}><span aria-hidden className="absolute inset-0 -translate-x-full animate-[shimmer_2.2s_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent" /></div></div>
    </div>
  );
}

/** Discount code field: pill input, applied-code chip with remove. */
export function CodeForm({ applied, error, onApply, onClear, initial = "" }: { applied: string | null; error?: string | null; onApply: (code: string) => void; onClear: () => void; initial?: string }) {
  const [v, setV] = useState(initial);
  if (applied) {
    return (
      <div className="flex items-center justify-between rounded-full bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-900">
        <span className="flex items-center gap-2"><Tag className="h-4 w-4" /><strong className="font-semibold">{applied}</strong> applied</span>
        <button type="button" onClick={() => { onClear(); setV(""); }} aria-label="Remove discount code" className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-emerald-100"><X className="h-3.5 w-3.5" /></button>
      </div>
    );
  }
  return (
    <div>
      <form className="flex h-12 items-center rounded-full border border-line bg-white pl-4 pr-1 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onApply(v.trim().toUpperCase()); }}>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Discount code" aria-label="Discount code" className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-caramel" />
        <button type="submit" className="h-10 rounded-full bg-cocoa px-5 text-[13px] font-medium text-ivory transition hover:opacity-85">Apply</button>
      </form>
      {error && <p role="alert" className="mt-2 px-1 text-[13px] text-red-700">{error}</p>}
    </div>
  );
}

/** Selectable card used for delivery and payment choices. */
export function ChoiceCard({ checked, onChange, name, title, body, right, icon }: { checked: boolean; onChange: () => void; name: string; title: string; body?: string; right?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <label className={cn("group flex cursor-pointer items-center gap-4 rounded-[12px] border bg-white p-4 transition duration-300 ease-phia sm:p-5", checked ? "border-brand shadow-[0_0_0_3px_rgba(123,92,196,0.14)]" : "border-line hover:border-caramel")}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition", checked ? "border-brand bg-brand text-white" : "border-line")}>{checked && <Check className="h-3.5 w-3.5" />}</span>
      {icon && <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition", checked ? "animate-pop bg-brand/10 text-brand" : "bg-surface text-muted")}>{icon}</span>}
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-cocoa">{title}</span>{body && <span className="mt-0.5 block text-[13px] leading-[20px] text-muted">{body}</span>}</span>
      {right && <span className="shrink-0 text-[14px] font-medium">{right}</span>}
    </label>
  );
}

export const TrustRow = ({ className }: { className?: string }) => (
  <ul className={cn("flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[12px] text-muted", className)}>
    {["Secure checkout", "M-PESA & card", "Made in Kenya"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-brand" />{t}</li>)}
  </ul>
);
