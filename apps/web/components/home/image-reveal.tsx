"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

/** Photograph that unveils with a rising clip-path and a settling zoom when scrolled into view. */
export function ImageReveal({ src, alt, sizes, className = "", delay = 0, caption }: { src: string; alt: string; sizes: string; className?: string; delay?: number; caption?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setOn(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`relative rounded-[12px] bg-surface/60 ${className}`}>
      <div className="group absolute inset-0 overflow-hidden rounded-[12px]"
        style={{ clipPath: on ? "inset(0 0 0 0 round 12px)" : "inset(100% 0 0 0 round 12px)", transition: `clip-path 1.2s cubic-bezier(.215,.61,.355,1) ${delay}ms` }}>
        <Image src={src} alt={alt} fill sizes={sizes} className={`object-cover transition-transform duration-[1600ms] ease-phia group-hover:scale-105 ${on ? "scale-100" : "scale-[1.25]"}`} />
        {caption && <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1.5 font-sans text-[12px] font-medium tracking-[0.24px] text-cocoa backdrop-blur">{caption}</span>}
      </div>
    </div>
  );
}
