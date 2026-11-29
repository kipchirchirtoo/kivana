"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, Minus, Plus, ShoppingBag, Store, Trash2 } from "lucide-react";
import { KENYA_COUNTIES } from "@kivana/shared";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { useCart, type CartLine } from "@/stores/cart";
import { usePublicSettings, useQuote } from "@/hooks/use-api";
import type { Product } from "@/types";
import { buttonClass, Select, Skeleton } from "@/components/ui/primitives";
import { ProductImage } from "@/components/product/product-image";
import { OrderSummary } from "@/components/checkout/order-summary";
import { CodeForm, FreeShipBar, TrustRow } from "@/components/checkout/ui";
import { Reveal } from "@/components/home/reveal";
import { BrandRail, Recommendations } from "@/components/checkout/extras";

function LineRow({ l, issue }: { l: CartLine; issue?: string }) {
  const { setQty, remove, swapVariant } = useCart();
  const { data: product } = useQuery({ queryKey: ["product", l.slug], queryFn: async () => (await api<Product>(`/products/${l.slug}`)).data, staleTime: 60_000 });
  const multi = !!product && product.variants.length > 1;
  const [leaving, setLeaving] = useState(false);
  const drop = () => { setLeaving(true); setTimeout(() => remove(l.variantId), 380); };
  return (
    <li className={`grid transition-[grid-template-rows,opacity,transform] duration-[380ms] ease-phia ${leaving ? "grid-rows-[0fr] -translate-x-6 opacity-0" : "grid-rows-[1fr] opacity-100"}`}><div className="min-h-0 overflow-hidden p-1 -m-1"><div className="group flex gap-4 rounded-[24px] border border-line bg-white p-4 shadow-shallow transition duration-500 ease-phia hover:shadow-float sm:gap-6 sm:p-5">
      <Link href={`/product/${l.slug}`} className="relative h-36 w-28 shrink-0 overflow-hidden rounded-[12px] bg-surface sm:h-44 sm:w-36">
        <div className="absolute inset-0 transition duration-700 ease-phia group-hover:scale-105"><ProductImage src={l.image} name={l.name} sizes="144px" /></div>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/product/${l.slug}`} className="block font-serif text-[22px] font-light leading-tight transition-opacity hover:opacity-60 sm:text-[26px]">{l.name}</Link>
            {multi
              ? <Select aria-label={`Size for ${l.name}`} value={l.variantId} className="mt-2 !h-10 w-44 !rounded-full !text-[13px]" onChange={(e) => { const v = product!.variants.find((x) => x.id === e.target.value); if (v) swapVariant(l.variantId, v); }}>
                  {product!.variants.map((v) => <option key={v.id} value={v.id} disabled={v.stock === 0}>{v.name} · {formatKES(v.price)}</option>)}
                </Select>
              : l.variantName && l.variantName !== "Standard" && l.variantName !== "Default" && <p className="mt-1 text-[13px] text-muted">{l.variantName}</p>}
            <p className="mt-1 text-[13px] text-muted">{formatKES(l.unitPrice)} each</p>
          </div>
          <p className="hidden shrink-0 font-serif text-[24px] font-light sm:block">{formatKES(l.unitPrice * l.quantity)}</p>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="flex h-11 items-center rounded-full border border-line bg-white">
            <button className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-surface" aria-label="Decrease quantity" onClick={() => setQty(l.variantId, l.quantity - 1)}><Minus className="h-3.5 w-3.5" /></button>
            <span className="w-7 text-center text-[14px]" aria-live="polite">{l.quantity}</span>
            <button className="flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-surface" aria-label="Increase quantity" onClick={() => setQty(l.variantId, l.quantity + 1)}><Plus className="h-3.5 w-3.5" /></button>
          </div>
          <p className="font-serif text-[22px] font-light sm:hidden">{formatKES(l.unitPrice * l.quantity)}</p>
          <button onClick={drop} aria-label={`Remove ${l.name}`} className="flex items-center gap-1.5 text-[13px] text-muted transition hover:text-red-700"><Trash2 className="h-4 w-4" />Remove</button>
        </div>
        {issue && <p role="alert" className="mt-2 text-[13px] text-red-700">{issue}</p>}
      </div>
    </div></div></li>
  );
}

export default function CartPage() {
  const lines = useCart((s) => s.lines);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [county, setCounty] = useState("Nairobi");
  const [code, setCode] = useState("");
  const { data: quote, isFetching } = useQuote({ country: "KE", county, shippingMethod: "standard", discountCode: code });
  const { data: settings } = usePublicSettings();

  if (!mounted) return <div className="container-page py-16"><Skeleton className="h-64 w-full" /></div>;
  if (lines.length === 0) {
    return (
      <div className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.3),transparent_60%)]" />
        <div className="container-page relative flex min-h-[60vh] flex-col items-center justify-center py-24 text-center animate-fade-up">
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-surface text-brand"><ShoppingBag className="h-8 w-8" /></span>
          <h1 className="mt-8 text-[48px] font-light leading-none md:text-[64px]">Your bag is <em>empty</em></h1>
          <p className="mt-4 max-w-md text-[16px] leading-[26px] text-muted">Looks like you haven't added anything yet. Discover body butters, scrubs and cleansers made in Kenya.</p>
          <Link href="/shop" className={buttonClass({ size: "lg", className: "mt-8" })}>Start shopping</Link>
        </div>
      </div>
    );
  }
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const issueFor = (id: string) => quote?.issues.find((i) => i.variantId === id)?.message;
  const blocked = (quote?.issues.length ?? 0) > 0;
  const subtotal = quote?.subtotal ?? lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.28),transparent_65%)]" />
      <div className="container-page relative py-12 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow animate-fade-up">Shopping bag</p>
            <h1 className="mt-2 animate-fade-up text-[52px] font-light leading-none md:text-[80px]">Your <em>bag</em> <span className="align-middle font-sans text-[16px] text-muted">({count} {count === 1 ? "item" : "items"})</span></h1>
          </div>
          <Link href="/shop" className="link-underline text-[14px]">← Continue shopping</Link>
        </div>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1.55fr_1fr] lg:gap-14">
          <div className="space-y-4">
            <Reveal><FreeShipBar subtotal={subtotal} /></Reveal>
            <ul className="space-y-4">
              {lines.map((l, i) => <Reveal key={l.variantId} delay={i * 90}><LineRow l={l} issue={issueFor(l.variantId)} /></Reveal>)}
            </ul>
          </div>

          <Reveal delay={120}>
            <aside className="h-fit rounded-[24px] border border-line bg-white p-6 shadow-float lg:sticky lg:top-28 sm:p-8">
              <h2 className="font-serif text-[30px] font-light leading-none">Order <em>summary</em></h2>
              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="county" className="eyebrow">Estimate delivery to</label>
                  <Select id="county" value={county} onChange={(e) => setCounty(e.target.value)} className="mt-2 !h-12 !rounded-full">{KENYA_COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select>
                </div>
                <CodeForm applied={quote?.discountApplied ?? null} error={code ? quote?.discountError : null} onApply={setCode} onClear={() => setCode("")} initial={code} />
              </div>
              <div className={isFetching ? "opacity-60 transition" : "transition"}><OrderSummary quote={quote} showShipping /></div>
              {blocked
                ? <button disabled className={buttonClass({ size: "lg", className: "mt-6 w-full opacity-50" })}>Resolve stock issues to continue</button>
                : <Link href={`/checkout${code && quote?.discountApplied ? `?code=${encodeURIComponent(code)}` : ""}`} className={buttonClass({ size: "lg", className: "mt-6 w-full" })}><Lock className="h-4 w-4" />Checkout securely</Link>}
              <TrustRow className="mt-4" />
              {settings?.shipping.pickupEnabled && <p className="mt-5 flex items-center gap-2 rounded-[12px] bg-surface px-4 py-3 text-[12px] text-muted"><Store className="h-4 w-4 shrink-0 text-brand" />Prefer to collect? Choose store pickup at {settings.store.address} during checkout.</p>}
            </aside>
          </Reveal>
        </div>
        <Recommendations />
      </div>
      <div className="pb-16"><BrandRail /></div>
    </div>
  );
}
