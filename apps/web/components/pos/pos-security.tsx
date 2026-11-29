"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { usePosLock } from "@/stores/pos-lock";
import { PinPad } from "./pin-pad";

const LOCK_AFTER_MS = 2 * 60_000; // till locks itself after 2 minutes without touch

/** Auto-lock timer + lock screen + first-time PIN creation for the till. */
export function PosSecurity() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { locked, hydrate, lock, unlock } = usePosLock();
  const last = useRef(Date.now());

  useEffect(() => { hydrate(); }, [hydrate]);

  // auto-lock on inactivity (only once a PIN exists, otherwise there'd be no way back in)
  useEffect(() => {
    if (!me?.hasPin || locked) return;
    last.current = Date.now();
    const mark = () => { last.current = Date.now(); };
    const evs = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
    evs.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const t = setInterval(() => { if (Date.now() - last.current > LOCK_AFTER_MS) lock(); }, 5000);
    return () => { clearInterval(t); evs.forEach((e) => window.removeEventListener(e, mark)); };
  }, [me?.hasPin, locked, lock]);

  const signOut = async () => { unlock(); await api("/auth/logout", { method: "POST" }).catch(() => undefined); qc.invalidateQueries({ queryKey: ["me"] }); };

  const shell = (children: React.ReactNode) => (
    <div className="fixed inset-0 z-[2000] flex flex-col items-center justify-center overflow-y-auto bg-ivory p-6">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.35),transparent_60%)]" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Kivana" className="relative mb-6 h-12 w-auto" />
      <div className="relative w-full">{children}</div>
    </div>
  );

  if (!me) return null;

  // First time: create a PIN
  if (!me.hasPin) {
    return shell(<CreatePin onDone={() => qc.invalidateQueries({ queryKey: ["me"] })} />);
  }

  if (locked) {
    return shell(
      <PinPad title="Till locked" subtitle={`Enter your PIN, ${me.fullName?.split(" ")[0] ?? "welcome back"}`}
        onSubmit={async (pin) => {
          try { await api("/staff/pin/verify", { method: "POST", json: { pin } }); unlock(); }
          catch (e) {
            if (e instanceof ApiError && e.code === "PIN_LOCKED") { unlock(); qc.invalidateQueries({ queryKey: ["me"] }); toast.error(e.message); return; }
            return (e as Error).message;
          }
        }}
        extra={<button onClick={signOut} className="text-[13px] text-muted underline underline-offset-4">Forgot PIN? Sign out</button>} />,
    );
  }
  return null;
}

function CreatePin({ onDone }: { onDone: () => void }) {
  const first = useRef<string | null>(null);
  const [stage, setStage] = useState<"new" | "confirm">("new");
  return stage === "new" ? (
    <PinPad key="new" title="Create your till PIN" subtitle="4 to 6 digits. You'll use it to unlock the till and approve voids. Don't share it." submitLabel="Next"
      onSubmit={async (pin) => { first.current = pin; setStage("confirm"); }} />
  ) : (
    <PinPad key="confirm" title="Confirm your PIN" subtitle="Enter it once more." submitLabel="Save PIN"
      onSubmit={async (pin) => {
        if (pin !== first.current) { setStage("new"); first.current = null; return "The PINs didn't match. Start again."; }
        try { await api("/staff/pin", { method: "POST", json: { pin } }); toast.success("PIN saved."); onDone(); }
        catch (e) { setStage("new"); first.current = null; return (e as Error).message; }
      }} />
  );
}
