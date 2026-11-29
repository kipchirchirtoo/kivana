"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Heart, Package, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import { usePublicSettings } from "@/hooks/use-api";
import type { Product } from "@/types";
import { ProductImage } from "@/components/product/product-image";
import { Reveal } from "@/components/home/reveal";
import { PhotoReel } from "@/components/home/photo-reel";

/** Numbers that glide to their new value instead of jumping. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); from.current = value; return; }
    const start = from.current, delta = value - start, t0 = performance.now(), dur = 600;
    if (delta === 0) return;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(start + delta * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={className}>{new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 }).format(Math.round(shown))}</span>;
}

/** "Complete your ritual": real popular products not already in the bag, one tap to add. */
export function Recommendations() {
  const lines = useCart((s) => s.lines);
  const add = useCart((s) => s.add);
  const { data } = useQuery({ queryKey: ["recs"], staleTime: 120_000, queryFn: async () => (await api<Product[]>("/products?sort=popular&pageSize=8")).data });
  const inBag = new Set(lines.map((l) => l.productId));
  const items = (data ?? []).filter((p) => !inBag.has(p.id) && p.inStock && p.variants.length > 0).slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="recs" className="mt-20">
      <Reveal>
        <p className="eyebrow">You might also love</p>
        <h2 id="recs" className="mt-2 font-serif text-[40px] font-light leading-none md:text-[56px]">Complete your <em>ritual</em></h2>
      </Reveal>
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        {items.map((p, i) => (
          <Reveal key={p.id} delay={i * 100}>
            <div className="group overflow-hidden rounded-[24px] border border-line bg-white shadow-shallow transition duration-500 ease-phia hover:-translate-y-1 hover:shadow-float">
              <Link href={`/product/${p.slug}`} className="relative block aspect-[4/5] overflow-hidden bg-surface">
                <div className="absolute inset-0 transition duration-700 ease-phia group-hover:scale-105"><ProductImage src={p.images[0]?.url} alt={p.images[0]?.alt} name={p.name} sizes="(max-width:1024px) 50vw, 22vw" /></div>
              </Link>
              <div className="p-4">
                <p className="truncate font-serif text-[19px] leading-tight">{p.name}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[14px]">{formatKES(p.priceMin)}</span>
                  <button onClick={() => { add(p, p.variants[0], 1, false); toast.success(`${p.name} added to your bag`); }} aria-label={`Add ${p.name} to bag`}
                    className="flex h-10 items-center gap-1.5 rounded-full bg-cocoa px-4 text-[13px] font-medium text-ivory transition active:scale-95 hover:opacity-85"><Plus className="h-4 w-4" />Add</button>
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Full-bleed rail of brand photographs that slides with scroll. */
export function BrandRail() {
  const { data: s } = usePublicSettings();
  const imgs = s?.instagram.images ?? [];
  if (imgs.length === 0) return null;
  return (
    <section className="mt-20 overflow-x-clip" aria-labelledby="rail">
      <Reveal className="text-center">
        <p className="eyebrow">Follow along</p>
        <h2 id="rail" className="mt-2 font-serif text-[36px] font-light leading-none md:text-[48px]">Made in Kenya, <em>made for your skin</em></h2>
      </Reveal>
      <PhotoReel items={imgs.map((im) => ({ url: im.url, link: im.link ?? s?.social.instagram ?? undefined }))} />
    </section>
  );
}

/** Photo card shown above the checkout summary: reassuring, on-brand, not a fake review. */
export function PhotoCard() {
  return (
    <div className="group relative mb-5 aspect-[16/9] overflow-hidden rounded-[24px] bg-night shadow-float">
      <Image src="/images/instagram/launch-06.jpg" alt="Kivana Peonies and Cashmere body butter" fill sizes="(max-width:1024px) 100vw, 420px" className="object-cover object-center transition duration-[1600ms] ease-phia group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-night/80 via-night/10 to-transparent" aria-hidden />
      <p className="absolute inset-x-5 bottom-4 font-serif text-[22px] font-light leading-tight text-white">Nourishing skin care, <em>made in Kenya.</em></p>
    </div>
  );
}

/** Three quiet reassurances under the checkout form. */
export function Assurances() {
  const items = [
    { icon: ShieldCheck, title: "Secure payment", body: "M-PESA and card, verified before we ship." },
    { icon: Package, title: "Packed with care", body: "Prepared by hand in Nairobi." },
    { icon: Heart, title: "We are here to help", body: "Questions? Reach us any time." },
  ];
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-3">
      {items.map(({ icon: I, title, body }, i) => (
        <Reveal key={title} delay={i * 90}>
          <div className="h-full rounded-[12px] border border-line bg-white p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/10 text-brand"><I className="h-4 w-4" /></span>
            <p className="mt-3 text-[14px] font-medium">{title}</p>
            <p className="mt-1 text-[12px] leading-[18px] text-muted">{title === "We are here to help" ? <>Questions? <Link href="/contact" className="underline">Contact us</Link>.</> : body}</p>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

/** Brand-coloured confetti burst for a successful order. Pure CSS, respects reduced motion. */
export function Confetti() {
  const colors = ["#7b5cc4", "#b9a2e6", "#e4608f", "#d9a86c", "#3f8fa8"];
  const pieces = Array.from({ length: 46 }, (_, i) => ({
    left: (i * 37) % 100, delay: (i % 9) * 90, dur: 2200 + (i % 7) * 260, size: 6 + (i % 4) * 3, color: colors[i % colors.length], round: i % 3 === 0, drift: ((i * 53) % 120) - 60,
  }));
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[1300] overflow-hidden motion-reduce:hidden">
      {pieces.map((p, i) => (
        <span key={i} className="absolute -top-4 block animate-confetti opacity-0"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * (p.round ? 1 : 1.8), background: p.color, borderRadius: p.round ? "9999px" : "2px", animationDelay: `${p.delay}ms`, animationDuration: `${p.dur}ms`, ["--drift" as string]: `${p.drift}px` }} />
      ))}
    </div>
  );
}
