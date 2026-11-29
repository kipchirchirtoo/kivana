"use client";
import Image from "next/image";
import { useRef } from "react";
import { useScrollProgress } from "./use-scroll";

/** Row of photographs that slides sideways as the section scrolls past, like Phia's brand rails. */
export function PhotoReel({ items }: { items: { url: string; link?: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useScrollProgress(root, (p) => {
    if (!track.current) return;
    const overflow = Math.max(0, track.current.scrollWidth - window.innerWidth);
    track.current.style.transform = `translate3d(${-overflow * p}px, 0, 0)`;
  });
  return (
    <div ref={root} className="relative left-1/2 mt-10 w-screen -translate-x-1/2 overflow-hidden">
      <div ref={track} className="flex w-max gap-3 px-4 will-change-transform md:px-6">
        {items.map((im, i) => (
          <a key={i} href={im.link ?? "#"} target="_blank" rel="noopener noreferrer" aria-label="View on Instagram"
            className={`group relative block h-[320px] w-[240px] shrink-0 overflow-hidden rounded-[12px] bg-surface md:h-[440px] md:w-[330px] ${i % 2 ? "md:mt-10" : ""}`}>
            <Image src={im.url} alt="Kivana Care on Instagram" fill sizes="330px" className="object-cover transition duration-700 ease-phia group-hover:scale-105" />
          </a>
        ))}
      </div>
    </div>
  );
}
