"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Sticky contents list that highlights the section currently being read. */
export function Toc({ items }: { items: { id: string; title: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: "-90px 0px -65% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="On this page" className="sticky top-28 hidden max-h-[calc(100dvh-8rem)] overflow-y-auto pr-4 lg:block">
      <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">On this page</p>
      <ol className="space-y-1 border-l border-line">
        {items.map((i, k) => (
          <li key={i.id}>
            <a href={`#${i.id}`} className={cn("-ml-px block border-l py-1.5 pl-4 text-[13px] leading-snug transition-colors", active === i.id ? "border-brand font-medium text-brand-deep" : "border-transparent text-muted hover:text-cocoa")}>
              <span className="mr-2 tabular-nums opacity-60">{String(k + 1).padStart(2, "0")}</span>{i.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
