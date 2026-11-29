"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Hero scroll choreography: copy drifts up and fades, the photograph lifts slower and eases in scale. */
export function HeroScroll({ text, media }: { text: ReactNode; media: ReactNode }) {
  const t = useRef<HTMLDivElement>(null);
  const m = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const y = window.scrollY, vh = window.innerHeight;
      if (y > vh * 1.4) return;
      const k = Math.min(1, y / vh);
      if (t.current) { t.current.style.transform = `translate3d(0, ${y * 0.22}px, 0)`; t.current.style.opacity = String(1 - k * 1.25); }
      if (m.current) m.current.style.transform = `translate3d(0, ${y * -0.08}px, 0) scale(${1 + k * 0.08})`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(run); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return (
    <>
      <div ref={t} className="will-change-transform">{text}</div>
      <div ref={m} className="will-change-transform">{media}</div>
    </>
  );
}
