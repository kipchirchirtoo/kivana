"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Minus, Plus, Truck } from "lucide-react";
import { toast } from "sonner";
import { formatKES } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import type { Product } from "@/types";
import { Badge, Button } from "@/components/ui/primitives";
import { WishlistButton } from "./wishlist-button";
import { cn } from "@/lib/utils";

export function PurchasePanel({ product, freeThreshold }: { product: Product; freeThreshold: number | null }) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const [variantId, setVariantId] = useState((product.variants.find((v) => v.stock > 0) ?? product.variants[0])?.id);
  const [qty, setQty] = useState(1);
  const v = product.variants.find((x) => x.id === variantId);
  const compare = v?.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : null;
  const stock = v?.stock ?? 0;
  const max = Math.min(stock, 20);

  const stockLabel = stock === 0 ? "Out of stock" : stock <= 5 ? `Only ${stock} left` : "In stock";

  return (
    <div className="lg:sticky lg:top-28 lg:self-start">
      <div className="flex flex-wrap gap-1.5">{product.badges.map((b) => <Badge key={b} tone="dark">{b}</Badge>)}</div>
      <p className="eyebrow mt-3">{product.category?.name}</p>
      <h1 className="mt-2 text-[40px] leading-[1.02] lg:text-[56px]">{product.name}</h1>
      {product.rating?.count ? <p className="mt-2 text-sm text-muted"><span className="text-clay">{"★".repeat(Math.round(product.rating.average ?? 0))}</span> {product.rating.average?.toFixed(1)} ({product.rating.count})</p> : null}
      <p className="mt-5 text-2xl">{v ? formatKES(v.price) : "-"}{compare && <span className="ml-3 text-base text-muted line-through">{formatKES(compare)}</span>}</p>
      {product.shortDescription && <p className="mt-5 leading-relaxed text-ink/85">{product.shortDescription}</p>}

      <fieldset className="mt-8">
        <legend className="eyebrow">Size</legend>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup">
          {product.variants.map((x) => (
            <button key={x.id} role="radio" aria-checked={x.id === variantId} onClick={() => { setVariantId(x.id); setQty(1); }}
              className={cn("min-w-20 rounded-full border px-5 py-2.5 text-[13px] transition", x.id === variantId ? "border-cocoa bg-cocoa text-white" : "border-line hover:border-cocoa", x.stock === 0 && "opacity-50")}>
              {x.name}{x.stock === 0 && " · sold out"}
            </button>
          ))}
        </div>
      </fieldset>

      <p className={cn("mt-5 text-sm", stock === 0 ? "text-red-700" : stock <= 5 ? "text-amber-800" : "text-emerald-800")} aria-live="polite">{stockLabel}</p>

      <div className="mt-5 flex items-center gap-4">
        <div className="flex items-center rounded-full border border-line bg-white" role="group" aria-label="Quantity">
          <button className="p-3 disabled:opacity-40" aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(qty - 1)}><Minus className="h-4 w-4" /></button>
          <span className="w-10 text-center" aria-live="polite">{qty}</span>
          <button className="p-3 disabled:opacity-40" aria-label="Increase quantity" disabled={qty >= max} onClick={() => setQty(qty + 1)}><Plus className="h-4 w-4" /></button>
        </div>
        <WishlistButton productId={product.id} label />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Button size="lg" disabled={!v || stock === 0} onClick={() => { add(product, v!, qty); toast.success(`${product.name} added to your bag`); }}>Add to bag</Button>
        <Button size="lg" variant="outline" disabled={!v || stock === 0} onClick={() => { add(product, v!, qty, false); router.push("/checkout"); }}>Buy now</Button>
      </div>

      <div className="mt-8 flex gap-3 border-t border-line pt-6 text-sm text-muted">
        <Truck className="mt-0.5 h-5 w-5 shrink-0 text-clay" aria-hidden />
        <p>Delivery fees and times are calculated at checkout for your location.{freeThreshold ? ` Free standard delivery on orders over ${formatKES(freeThreshold)}.` : ""} Store pickup available at Superior Centre, GM4, Nairobi.</p>
      </div>
    </div>
  );
}
