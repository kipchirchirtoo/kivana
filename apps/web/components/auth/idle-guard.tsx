"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { TIMEOUT_FLAG } from "./staff-sign-in";
import { Button } from "@/components/ui/primitives";

const WARN_BEFORE_MS = 60_000;
const HEARTBEAT_MS = 60_000;
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

/**
 * Automatic sign-out for staff. Tracks real activity, tells the server (heartbeat) so its own idle timer
 * stays in step, warns for the last minute, then signs out. The server enforces the same limit, so this
 * is not the only line of defence: a stale tab will also be rejected by the API.
 */
export function IdleGuard({ idleMinutes }: { idleMinutes: number }) {
  const qc = useQueryClient();
  const last = useRef(Date.now());
  const lastBeat = useRef(Date.now());
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const limit = idleMinutes * 60_000;
    const mark = () => { last.current = Date.now(); };
    EVENTS.forEach((e) => window.addEventListener(e, mark, { passive: true }));

    const onAuth = () => qc.invalidateQueries({ queryKey: ["me"] });
    window.addEventListener("kivana:auth-changed", onAuth);

    const tick = setInterval(async () => {
      const idle = Date.now() - last.current;
      if (idle >= limit) {
        clearInterval(tick);
        try { sessionStorage.setItem(TIMEOUT_FLAG, "1"); } catch { /* storage blocked */ }
        await api("/auth/logout", { method: "POST" }).catch(() => undefined);
        qc.invalidateQueries({ queryKey: ["me"] });
        return;
      }
      setLeft(idle >= limit - WARN_BEFORE_MS ? Math.ceil((limit - idle) / 1000) : null);
      // Only tell the server we're alive if the person actually did something since the last beat.
      if (last.current > lastBeat.current && Date.now() - lastBeat.current >= HEARTBEAT_MS) {
        lastBeat.current = Date.now();
        api("/staff/heartbeat", { method: "POST" }).catch(() => undefined);
      }
    }, 1000);

    return () => { clearInterval(tick); EVENTS.forEach((e) => window.removeEventListener(e, mark)); window.removeEventListener("kivana:auth-changed", onAuth); };
  }, [idleMinutes, qc]);

  if (left === null) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-label="Session about to expire" className="fixed inset-0 z-[3000] flex items-center justify-center bg-night/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-[24px] bg-white p-7 text-center shadow-float">
        <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-muted">Still there?</p>
        <p className="mt-2 font-serif text-[56px] font-light leading-none">{left}<span className="text-[20px]">s</span></p>
        <p className="mt-3 text-[14px] text-muted">For your security you'll be signed out soon because there's been no activity.</p>
        <Button className="mt-6 w-full" size="lg" onClick={() => { last.current = Date.now(); setLeft(null); api("/staff/heartbeat", { method: "POST" }).catch(() => undefined); }}>Stay signed in</Button>
      </div>
    </div>
  );
}
