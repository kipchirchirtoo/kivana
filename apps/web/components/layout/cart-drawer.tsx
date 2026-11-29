"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Lock, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useCart } from "@/stores/cart";
import { usePublicSettings, useQuote } from "@/hooks/use-api";
import { buttonClass, Dialog, DialogContent } from "@/components/ui/primitives";
import { ProductImage } from "@/components/product/product-image";
import { formatKES } from "@/lib/utils";

/** Slide-in bag: clear header with item count, free-delivery progress (from your real settings), pill steppers, sticky checkout. */
export function CartDrawer() {
  const { lines, open, setOpen, setQty, remove } = useCart();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { data: quote } = useQuote({});
  const { data: settings } = usePublicSettings();
  const items = mounted ? lines : [];
  const count = items.reduce((s, l) => s + l.quantity, 0);
  const subtotal = quote?.subtotal ?? items.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const free = settings?.shipping.freeThreshold ?? null;
  const toFree = free ? Math.max(0, free - subtotal) : 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent side="right" title="Shopping bag" description="Items in your shopping bag">
        <div className="flex h-full flex-col bg-ivory">
          <div className="flex items-center justify-between px-6 pb-4 pt-6">
            <h2 className="font-serif text-[30px] font-light leading-none">Your <em>bag</em>{count > 0 && <span className="ml-2 align-middle font-sans text-[13px] text-muted">({count})</span>}</h2>
            <button onClick={() => setOpen(false)} aria-label="Close bag" className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface"><X className="h-5 w-5" /></button>
          </div>

          {free && items.length > 0 && (
            <div className="mx-6 mb-2 rounded-[12px] bg-surface p-3.5">
              <p className="text-[13px]">{toFree > 0 ? <>You're <strong className="font-semibold">{formatKES(toFree)}</strong> away from free delivery</> : <strong className="font-semibold text-brand-deep">You've unlocked free delivery</strong>}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-gradient-to-r from-brand to-rose transition-all duration-500 ease-phia" style={{ width: `${Math.min(100, (subtotal / free) * 100)}%` }} /></div>
            </div>
          )}

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-surface text-brand"><ShoppingBag className="h-7 w-7" /></span>
              <h3 className="mt-5 font-serif text-[28px] font-light">Your bag is empty</h3>
              <p className="mt-2 text-[14px] leading-[22px] text-muted">Discover body butters, scrubs and cleansers made in Kenya.</p>
              <Link href="/shop" onClick={() => setOpen(false)} className={buttonClass({ size: "lg", className: "mt-6" })}>Start shopping</Link>
            </div>
          ) : (
            <>
              <ul className="flex-1 space-y-1 overflow-y-auto px-6 py-2">
                {items.map((l) => {
                  const q = quote?.items.find((i) => i.variantId === l.variantId);
                  const unit = q?.unitPrice ?? l.unitPrice;
                  return (
                    <li key={l.variantId} className="flex gap-4 border-b border-line py-5 last:border-0">
                      <Link href={`/product/${l.slug}`} onClick={() => setOpen(false)} className="relative h-[104px] w-[84px] shrink-0 overflow-hidden rounded-[12px] bg-surface">
                        <ProductImage src={l.image} name={l.name} sizes="84px" />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <Link href={`/product/${l.slug}`} onClick={() => setOpen(false)} className="block truncate font-serif text-[19px] leading-tight hover:opacity-70">{l.name}</Link>
                            {l.variantName && l.variantName !== "Default" && l.variantName !== "Standard" && <p className="mt-0.5 text-[12px] text-muted">{l.variantName}</p>}
                            <p className="mt-0.5 text-[12px] text-muted">{formatKES(unit)} each</p>
                          </div>
                          <p className="shrink-0 text-[15px] font-medium">{formatKES(unit * l.quantity)}</p>
                        </div>
                        <div className="mt-auto flex items-center justify-between pt-3">
                          <div className="flex h-10 items-center rounded-full border border-line bg-white">
                            <button className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface" aria-label="Decrease quantity" onClick={() => setQty(l.variantId, l.quantity - 1)}><Minus className="h-3.5 w-3.5" /></button>
                            <span className="w-6 text-center text-[14px]" aria-live="polite">{l.quantity}</span>
                            <button className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-surface disabled:opacity-40" aria-label="Increase quantity" disabled={!!q && l.quantity >= q.stock} onClick={() => setQty(l.variantId, l.quantity + 1)}><Plus className="h-3.5 w-3.5" /></button>
                          </div>
                          <button onClick={() => remove(l.variantId)} aria-label={`Remove ${l.name}`} className="flex items-center gap-1.5 text-[12px] text-muted transition hover:text-red-700"><Trash2 className="h-3.5 w-3.5" />Remove</button>
                        </div>
                        {q && q.quantity > q.stock && <p role="alert" className="mt-1 text-[12px] text-red-700">{q.stock === 0 ? "Out of stock" : `Only ${q.stock} left`}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t border-line bg-white px-6 pb-6 pt-5 shadow-[0_-8px_24px_-16px_rgba(43,36,51,0.25)]">
                <div className="flex items-baseline justify-between"><span className="text-[14px] text-muted">Subtotal</span><span className="font-serif text-[28px] font-light leading-none">{formatKES(subtotal)}</span></div>
                <p className="mt-1.5 text-[12px] text-muted">Delivery and discount codes are applied at checkout.</p>
                <Link href="/checkout" onClick={() => setOpen(false)} className={buttonClass({ size: "lg", className: "mt-4 w-full" })}><Lock className="h-4 w-4" />Checkout securely</Link>
                <div className="mt-2 flex gap-2">
                  <Link href="/cart" onClick={() => setOpen(false)} className={buttonClass({ variant: "outline", className: "flex-1" })}>View bag</Link>
                  <button onClick={() => setOpen(false)} className={buttonClass({ variant: "ghost", className: "flex-1" })}>Keep shopping</button>
                </div>
                <p className="mt-3 text-center text-[11px] text-muted">Pay with M-PESA or card · Secure checkout</p>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
