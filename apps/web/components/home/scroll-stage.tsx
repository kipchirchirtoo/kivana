"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** 0 → 1 as `p` moves from `a` to `b`. */
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

interface Props {
  image: string;
  imageAlt: string;
  heading: string;
  body: string;
  cta: { label: string; href: string };
  card: { eyebrow: string; title: string; meta?: string | null };
}

/**
 * Phia-style pinned scroll scene: the light page dims to a dark stage while a framed photograph
 * rises into the centre, a product card pops over it, and copy fades in either side.
 * Progress is derived from scroll position and applied imperatively (no React re-renders per frame).
 */
export function ScrollStage({ image, imageAlt, heading, body, cta, card }: Props) {
  const root = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;

    const apply = (p: number) => {
      const dim = ease(seg(p, 0, 0.28));
      const rise = ease(seg(p, 0.08, 0.5));
      const cardIn = ease(seg(p, 0.55, 0.72));
      const l = ease(seg(p, 0.36, 0.56));
      const r = ease(seg(p, 0.46, 0.66));
      if (bg.current) bg.current.style.opacity = String(dim);
      if (frame.current) {
        frame.current.style.opacity = String(clamp(rise * 1.6));
        frame.current.style.transform = `translate3d(0, ${(1 - rise) * 70}vh, 0) scale(${0.86 + rise * 0.14})`;
      }
      if (left.current) { left.current.style.opacity = String(l); left.current.style.transform = `translate3d(${(1 - l) * -32}px,0,0)`; }
      if (right.current) { right.current.style.opacity = String(r); right.current.style.transform = `translate3d(${(1 - r) * 32}px,0,0)`; }
      if (pop.current) { pop.current.style.opacity = String(cardIn); pop.current.style.transform = `translate3d(0, ${(1 - cardIn) * 28}px, 0) scale(${0.95 + cardIn * 0.05})`; }
    };

    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const range = r.height - window.innerHeight;
      apply(range > 0 ? clamp(-r.top / range) : 0);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };

    if (reduce) { apply(1); return; }
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <section ref={root} aria-label="Kivana story" className="relative h-[330dvh] bg-ivory motion-reduce:h-auto">
      <div className="sticky top-0 flex h-[100dvh] items-center justify-center overflow-hidden motion-reduce:static motion-reduce:min-h-[100dvh] motion-reduce:py-20">
        <div ref={bg} className="absolute inset-0 bg-night" style={{ opacity: 0 }} aria-hidden />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_60%,rgba(123,92,196,0.35),transparent_60%)]" aria-hidden />

        <div ref={left} className="absolute left-6 top-[14%] z-10 max-w-[240px] text-white md:left-[6vw] md:top-auto md:max-w-[300px]" style={{ opacity: 0 }}>
          <h2 className="font-serif text-[30px] font-light leading-[1.1] md:text-[44px]">{heading}</h2>
        </div>

        <div ref={frame} className="relative z-10 aspect-[3/4] w-[min(72vw,340px)] overflow-hidden rounded-[12px] bg-night shadow-float md:w-[min(30vw,430px)]" style={{ opacity: 0, transform: "translate3d(0,70vh,0) scale(.86)" }}>
          <Image src={image} alt={imageAlt} fill sizes="(max-width:768px) 72vw, 430px" className="object-cover" />
          <div ref={pop} className="absolute inset-x-3 bottom-3 rounded-[12px] bg-white p-3 text-cocoa shadow-float" style={{ opacity: 0 }}>
            <p className="font-sans text-[11px] text-muted">{card.eyebrow}</p>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-sans text-[14px] font-medium leading-tight">{card.title}</p>
              {card.meta && <p className="font-sans text-[14px] font-medium">{card.meta}</p>}
            </div>
          </div>
        </div>

        <div ref={right} className="absolute bottom-[9%] right-6 z-10 max-w-[260px] text-white md:bottom-auto md:right-[6vw] md:max-w-[320px]" style={{ opacity: 0 }}>
          <p className="font-sans text-[16px] leading-[26px] text-white/90">{body}</p>
          <Link href={cta.href} className="mt-6 inline-flex h-11 items-center justify-center rounded-full border border-white/60 px-6 font-sans text-[14px] font-medium text-white transition-colors hover:bg-white/10">{cta.label}</Link>
        </div>
      </div>
    </section>
  );
}
