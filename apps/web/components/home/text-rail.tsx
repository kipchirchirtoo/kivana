"use client";
import { useRef } from "react";
import { useScrollProgress } from "./use-scroll";

/** Oversized serif phrase that glides sideways as you scroll past it. */
export function TextRail({ words }: { words: string[] }) {
  const root = useRef<HTMLDivElement>(null);
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  useScrollProgress(root, (p) => {
    if (a.current) a.current.style.transform = `translate3d(${-p * 28 + 4}%,0,0)`;
    if (b.current) b.current.style.transform = `translate3d(${p * 28 - 24}%,0,0)`;
  });
  const row = (i: number) => words.map((w, k) => <span key={k} className="shrink-0 pr-[0.5em]">{(k + i) % 2 ? <em>{w}</em> : w}<span className="px-[0.5em] text-lilac">✦</span></span>);
  return (
    <div ref={root} aria-hidden className="select-none overflow-hidden py-10 font-serif text-[64px] font-light leading-[1.05] text-cocoa md:text-[120px]">
      <div ref={a} className="flex w-max will-change-transform">{row(0)}{row(0)}</div>
      <div ref={b} className="flex w-max will-change-transform text-cocoa/25">{row(1)}{row(1)}</div>
    </div>
  );
}
