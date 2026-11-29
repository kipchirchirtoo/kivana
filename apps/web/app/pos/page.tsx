"use client";
import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Printer, ScanBarcode, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn, formatKES } from "@/lib/utils";
import { usePosCart } from "@/stores/pos";
import { Button, Dialog, DialogContent, Input } from "@/components/ui/primitives";
import { PaymentDialog } from "@/components/pos/payment-dialog";
import { Receipt } from "@/components/pos/receipt";
import type { CatalogItem, PosQuote, PosSale } from "@/components/pos/types";

export default function PosSellPage() {
  const qc = useQueryClient();
  const cart = usePosCart();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [pay, setPay] = useState(false);
  const [done, setDone] = useState<PosSale | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: catalog = [], isLoading } = useQuery({
    queryKey: ["pos-catalog"], refetchInterval: 60_000,
    queryFn: async () => (await api<CatalogItem[]>("/pos/catalog")).data,
  });
  const items = cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }));
  const { data: quote } = useQuery({
    queryKey: ["pos-quote", items, cart.discountCode], enabled: items.length > 0, placeholderData: (p) => p,
    queryFn: async () => (await api<PosQuote>("/pos/quote", { method: "POST", json: { items, discountCode: cart.discountCode || undefined } })).data,
  });

  const categories = useMemo(() => [...new Set(catalog.map((c) => c.category).filter(Boolean))] as string[], [catalog]);
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return catalog.filter((c) => (cat === "all" || c.category === cat) && (!s || `${c.productName} ${c.variantName} ${c.sku} ${c.barcode ?? ""}`.toLowerCase().includes(s)));
  }, [catalog, q, cat]);

  const addItem = (c: CatalogItem) => {
    if (c.stock <= 0) { toast.error(`${c.productName} is out of stock.`); return; }
    const inCart = cart.lines.find((l) => l.variantId === c.variantId)?.quantity ?? 0;
    if (inCart >= c.stock) { toast.error(`Only ${c.stock} in stock.`); return; }
    cart.add({ variantId: c.variantId, name: c.productName, variantName: c.variantName, sku: c.sku, unitPrice: c.price, stock: c.stock });
  };

  /** Barcode scanners type the code then press Enter: an exact SKU/barcode match goes straight to the basket. */
  const onSearchEnter = () => {
    const s = q.trim().toLowerCase();
    if (!s) return;
    const hit = catalog.find((c) => c.barcode?.toLowerCase() === s || c.sku.toLowerCase() === s);
    if (hit) { addItem(hit); setQ(""); } else if (visible.length === 1) { addItem(visible[0]); setQ(""); }
    else toast.error("No exact match. Tap a product to add it.");
  };

  const finish = (sale: PosSale) => { setPay(false); setDone(sale); cart.clear(); qc.invalidateQueries({ queryKey: ["pos-catalog"] }); qc.invalidateQueries({ queryKey: ["pos-sales"] }); };
  const total = quote?.grandTotal ?? cart.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const blocked = !quote || quote.issues.length > 0 || cart.lines.length === 0;

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[1fr_400px]">
      {/* Products */}
      <section className="flex min-h-0 flex-col p-3 sm:p-5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input ref={searchRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
              placeholder="Search, or scan a barcode…" className="h-12 pl-11" aria-label="Search products or scan barcode" />
            <ScanBarcode className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          </div>
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {["all", ...categories].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={cn("shrink-0 rounded-full border px-4 py-2 text-[13px] font-medium", cat === c ? "border-brand bg-brand text-white" : "border-line bg-white text-cocoa hover:bg-surface")}>{c === "all" ? "All" : c}</button>
          ))}
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {isLoading ? <p className="p-6 text-center text-muted">Loading products…</p>
            : visible.length === 0 ? <p className="p-10 text-center text-muted">{catalog.length === 0 ? "No published products yet. Add products in the admin area." : "No products match your search."}</p>
            : (
              <div className="grid grid-cols-2 gap-3 pb-4 sm:grid-cols-3 xl:grid-cols-4">
                {visible.map((c) => (
                  <button key={c.variantId} onClick={() => addItem(c)} disabled={c.stock <= 0}
                    className="group flex flex-col overflow-hidden rounded-[12px] border border-line bg-white text-left shadow-shallow transition active:scale-[0.98] enabled:hover:border-brand disabled:opacity-50">
                    <div className="relative aspect-square bg-surface">
                      {c.imageUrl ? <Image src={c.imageUrl} alt="" fill sizes="200px" className="object-cover" /> : <div className="flex h-full items-center justify-center font-serif text-3xl italic text-caramel">K</div>}
                      <span className={cn("absolute right-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-medium", c.stock <= 0 ? "bg-red-600 text-white" : c.stock <= c.lowStockThreshold ? "bg-amber-400 text-black" : "bg-white/90 text-cocoa")}>
                        {c.stock <= 0 ? "Out" : `${c.stock} left`}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="line-clamp-2 text-[13px] font-medium leading-tight">{c.productName}</p>
                      {c.variantName && c.variantName !== "Default" && <p className="text-[12px] text-muted">{c.variantName}</p>}
                      <p className="mt-1 text-[14px] font-semibold text-brand-deep">{formatKES(c.price)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
        </div>
      </section>

      {/* Basket */}
      <aside className="flex min-h-0 flex-col border-t border-line bg-white lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-serif text-[22px] font-light">Current sale</h2>
          {cart.lines.length > 0 && <button onClick={() => cart.clear()} className="text-[12px] text-muted underline">Clear</button>}
        </div>
        <div className="min-h-[120px] flex-1 overflow-y-auto px-4">
          {cart.lines.length === 0 ? <p className="py-12 text-center text-muted">Tap a product or scan a barcode to start.</p> : cart.lines.map((l) => (
            <div key={l.variantId} className="flex items-center gap-3 border-b border-line py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium">{l.name}</p>
                <p className="text-[12px] text-muted">{formatKES(l.unitPrice)}{l.variantName && l.variantName !== "Default" ? ` · ${l.variantName}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <button aria-label="Decrease" onClick={() => cart.setQty(l.variantId, l.quantity - 1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-line hover:bg-surface"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center text-[15px] font-medium">{l.quantity}</span>
                <button aria-label="Increase" onClick={() => cart.setQty(l.variantId, l.quantity + 1)} disabled={l.quantity >= l.stock} className="flex h-9 w-9 items-center justify-center rounded-full border border-line hover:bg-surface disabled:opacity-40"><Plus className="h-4 w-4" /></button>
              </div>
              <p className="w-20 text-right text-[14px] font-medium">{formatKES(l.unitPrice * l.quantity)}</p>
              <button aria-label="Remove" onClick={() => cart.setQty(l.variantId, 0)} className="text-muted hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <div className="space-y-3 border-t border-line p-4">
          <div className="flex gap-2">
            <Input placeholder="Discount code" value={cart.discountCode} onChange={(e) => cart.setDiscount(e.target.value.toUpperCase())} className="h-10" aria-label="Discount code" />
          </div>
          {quote?.discountError && cart.discountCode && <p className="text-[12px] text-red-700">{quote.discountError}</p>}
          {quote?.issues[0] && <p className="text-[12px] text-red-700">{quote.issues[0].message}</p>}
          <dl className="space-y-1 text-[14px]">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{formatKES(quote?.subtotal ?? total)}</dd></div>
            {!!quote?.discountTotal && <div className="flex justify-between"><dt className="text-muted">Discount {quote.discountApplied}</dt><dd>-{formatKES(quote.discountTotal)}</dd></div>}
            {!!quote?.taxTotal && <div className="flex justify-between"><dt className="text-muted">Tax</dt><dd>{formatKES(quote.taxTotal)}</dd></div>}
            <div className="flex justify-between pt-1 text-[22px] font-semibold"><dt>Total</dt><dd>{formatKES(total)}</dd></div>
          </dl>
          <Button size="lg" className="h-14 w-full text-[16px]" disabled={blocked} onClick={() => setPay(true)}>Charge {formatKES(total)}</Button>
        </div>
      </aside>

      <PaymentDialog open={pay} onClose={() => setPay(false)} total={total} onDone={finish} />

      <Dialog open={!!done} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent title="Sale complete" className="left-1/2 top-1/2 max-h-[92dvh] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[24px] p-6">
          {done && (
            <>
              {done.paymentMethod === "cash" && done.cashChange != null && Number(done.cashChange) > 0 && (
                <p className="mb-3 rounded-[12px] bg-emerald-50 p-3 text-center text-[18px] font-semibold text-emerald-800">Give change: {formatKES(Number(done.cashChange))}</p>
              )}
              <div className="rounded-[12px] border border-line"><Receipt sale={done} /></div>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" />Print receipt</Button>
                <Button className="flex-1" onClick={() => { setDone(null); searchRef.current?.focus(); }}>New sale</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
