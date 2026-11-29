"use client";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { formatKES } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import type { Product } from "@/types";
import { Badge, Button } from "@/components/ui/primitives";
import { ProductImage } from "./product-image";
import { WishlistButton } from "./wishlist-button";

export function ProductCard({ product, priority }: { product: Product; priority?: boolean }) {
  const add = useCart((s) => s.add);
  const firstAvailable = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id);
  const variant = product.variants.find((v) => v.id === variantId) ?? firstAvailable;
  const compare = variant?.compareAtPrice && variant.compareAtPrice > variant.price ? variant.compareAtPrice : null;
  const badges = [...product.badges, ...(!product.inStock ? ["Sold out"] : [])];

  return (
    <article className="group relative flex flex-col">
      <Link href={`/product/${product.slug}`} className="relative block aspect-[4/5] overflow-hidden rounded-[8px] bg-white shadow-shallow" aria-label={product.name}>
        <ProductImage src={product.images[0]?.url} alt={product.images[0]?.alt} name={product.name} sizes="(max-width:640px) 50vw, (max-width:1024px) 33vw, 25vw" priority={priority}
          className="transition duration-700 group-hover:scale-[1.03]" />
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1">
          {badges.map((b) => <Badge key={b} tone={b === "Sold out" ? "default" : "dark"}>{b}</Badge>)}
        </div>
      </Link>
      <WishlistButton productId={product.id} className="absolute right-3 top-3 rounded-full bg-white/90 p-2 shadow-shallow" />
      <div className="mt-4 flex flex-1 flex-col">
        <p className="eyebrow">{product.category?.name}</p>
        <h3 className="mt-1 text-[22px] leading-[1.1]"><Link href={`/product/${product.slug}`} className="hover:text-clay">{product.name}</Link></h3>
        <p className="mt-1.5 font-sans text-[12px] font-medium tracking-[0.12px] text-cocoa">
          {variant ? formatKES(variant.price) : formatKES(product.priceMin)}
          {compare && <span className="ml-2 text-muted line-through">{formatKES(compare)}</span>}
          {product.variants.length > 1 && !variant && <span className="text-muted"> from</span>}
        </p>
        {product.variants.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Size">
            {product.variants.map((v) => (
              <button key={v.id} role="radio" aria-checked={v.id === variantId} disabled={v.stock === 0} onClick={() => setVariantId(v.id)}
                className={`rounded-full border px-3 py-1 text-[11px] transition ${v.id === variantId ? "border-cocoa bg-cocoa text-white" : "border-line bg-white hover:border-cocoa"} disabled:text-muted/50 disabled:line-through`}>
                {v.name}
              </button>
            ))}
          </div>
        )}
        <Button variant="outline" size="md" className="mt-4 w-full" disabled={!variant || variant.stock === 0}
          onClick={() => { add(product, variant!, 1, true); toast.success(`${product.name} added to your bag`); }}>
          {variant && variant.stock > 0 ? "Quick add" : "Sold out"}
        </Button>
      </div>
    </article>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}><div className="skeleton aspect-[4/5]" /><div className="skeleton mt-4 h-3 w-1/3" /><div className="skeleton mt-2 h-5 w-3/4" /><div className="skeleton mt-2 h-4 w-1/4" /></div>
      ))}
    </div>
  );
}
