"use client";
import { useEffect, type RefObject } from "react";

/** Calls `fn(progress)` on every animation frame while the element is near the viewport.
 *  progress: 0 when the element's top enters the bottom of the screen, 1 when its bottom leaves the top. */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, fn: (p: number, rect: DOMRect) => void) {
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.bottom < -200 || r.top > vh + 200) return;
      fn(Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))), r);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(run); };
    run();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
