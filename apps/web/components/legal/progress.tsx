"use client";
import { useEffect, useRef } from "react";

/** Thin reading-progress bar pinned to the top of the viewport. */
export function ReadingProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const run = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(run); };
    run();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return <div aria-hidden className="fixed inset-x-0 top-0 z-[1100] h-[3px]"><div ref={bar} className="h-full origin-left bg-gradient-to-r from-brand via-rose to-gold" style={{ transform: "scaleX(0)" }} /></div>;
}
