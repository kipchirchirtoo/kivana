"use client";
import { useRef, type ReactNode } from "react";
import { useScrollProgress } from "./use-scroll";

/** Moves its children vertically (and optionally scales) as the element scrolls through the viewport. */
export function Parallax({ children, shift = 60, scale = 0, className = "" }: { children: ReactNode; shift?: number; scale?: number; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useScrollProgress(outer, (p) => {
    if (inner.current) inner.current.style.transform = `translate3d(0, ${(0.5 - p) * shift * 2}px, 0) scale(${1 + scale * p})`;
  });
  return <div ref={outer} className={className}><div ref={inner} className="h-full will-change-transform">{children}</div></div>;
}
