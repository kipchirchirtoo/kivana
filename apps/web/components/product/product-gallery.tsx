"use client";
import { useState } from "react";
import type { ProductImage as Img } from "@/types";
import { cn } from "@/lib/utils";
import { ProductImage } from "./product-image";

export function ProductGallery({ images, name }: { images: Img[]; name: string }) {
  const [i, setI] = useState(0);
  const current = images[i];
  return (
    <div className="grid gap-3 lg:grid-cols-[88px_1fr]">
      <div className="relative order-1 aspect-[4/5] overflow-hidden rounded-[24px] bg-white shadow-shallow lg:order-2">
        <ProductImage src={current?.url} alt={current?.alt} name={name} sizes="(max-width:1024px) 100vw, 50vw" priority />
      </div>
      {images.length > 1 && (
        <ul className="order-2 flex gap-2 lg:order-1 lg:flex-col" aria-label="Product images">
          {images.map((im, idx) => (
            <li key={im.url} className="w-20 lg:w-full">
              <button onClick={() => setI(idx)} aria-label={`Show image ${idx + 1}`} aria-current={idx === i}
                className={cn("relative block aspect-[4/5] w-full overflow-hidden rounded-[8px] border bg-white", idx === i ? "border-cocoa" : "border-transparent hover:border-line")}>
                <ProductImage src={im.url} alt={im.alt} name={name} sizes="88px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
