import { formatKES } from "@/lib/utils";
import type { Quote } from "@/types";
import { ProductImage } from "@/components/product/product-image";
import { AnimatedNumber } from "./extras";

/** Order lines (thumbnail + quantity badge) and the totals. Used by the bag and by checkout. */
export function OrderSummary({ quote, showShipping, items }: { quote?: Quote; showShipping?: boolean; items?: boolean }) {
  if (!quote) return <div className="mt-6 space-y-3"><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-2/3" /><div className="skeleton h-8 w-1/2" /></div>;
  const Row = ({ k, v, accent }: { k: string; v: string; accent?: boolean }) => (
    <div className="flex justify-between text-[14px]"><dt className="text-muted">{k}</dt><dd className={accent ? "font-medium text-emerald-700" : ""}>{v}</dd></div>
  );
  const ship = quote.selectedShipping ? (quote.shippingTotal === 0 ? "Free" : formatKES(quote.shippingTotal)) : showShipping ? "Calculated at checkout" : "-";
  return (
    <div className="mt-5">
      {items && (
        <ul className="mb-5 space-y-4 border-b border-line pb-5">
          {quote.items.map((i) => (
            <li key={i.variantId} className="flex items-center gap-4">
              <div className="relative h-[72px] w-[58px] shrink-0">
                <div className="relative h-full w-full overflow-hidden rounded-[8px] bg-surface">{i.imageUrl ? <ProductImage src={i.imageUrl} name={i.productName} sizes="58px" /> : <span className="flex h-full w-full items-center justify-center font-serif text-xl italic text-caramel">K</span>}</div>
                <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-cocoa px-1 text-[11px] font-medium text-ivory">{i.quantity}</span>
              </div>
              <div className="min-w-0 flex-1"><p className="truncate font-serif text-[17px] leading-tight">{i.productName}</p>{i.variantName && i.variantName !== "Standard" && i.variantName !== "Default" && <p className="text-[12px] text-muted">{i.variantName}</p>}</div>
              <p className="shrink-0 text-[14px]">{formatKES(i.unitPrice * i.quantity)}</p>
            </li>
          ))}
        </ul>
      )}
      <dl className="space-y-2.5">
        <Row k="Subtotal" v={formatKES(quote.subtotal)} />
        {quote.discountTotal > 0 && <Row k={`Discount (${quote.discountApplied})`} v={`−${formatKES(quote.discountTotal)}`} accent />}
        <Row k="Delivery" v={ship} accent={quote.selectedShipping != null && quote.shippingTotal === 0} />
        {quote.taxTotal > 0 && <Row k="Tax (included)" v={formatKES(quote.taxTotal)} />}
      </dl>
      <div className="mt-4 flex items-baseline justify-between border-t border-line pt-4">
        <span className="text-[15px] font-medium">Total</span>
        <span className="font-serif text-[34px] font-light leading-none tracking-[-0.01em]"><span className="mr-1.5 font-sans text-[12px] text-muted">KES</span><AnimatedNumber value={quote.grandTotal} /></span>
      </div>
    </div>
  );
}
