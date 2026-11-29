"use client";
import { formatKES } from "@/lib/utils";
import { usePublicSettings } from "@/hooks/use-api";
import type { PosSale } from "./types";

const METHOD = { cash: "Cash", mpesa: "M-PESA", card: "Card" } as const;

/** 80mm till receipt. Rendered on screen and, via the .receipt-print print rules, on the thermal printer. */
export function Receipt({ sale }: { sale: PosSale }) {
  const { data: s } = usePublicSettings();
  const paid = sale.payments[0];
  return (
    <div className="receipt-print mx-auto w-[300px] bg-white p-4 font-mono text-[12px] leading-[1.5] text-black">
      <div className="text-center">
        <p className="text-[15px] font-bold">{s?.store.brandName ?? "KIVANA CARE"}</p>
        <p>{s?.store.address}</p>
        {s?.store.phone && <p>{s.store.phone}</p>}
      </div>
      <hr className="my-2 border-dashed border-black/40" />
      <p>Receipt: {sale.orderNumber}</p>
      <p>{new Date(sale.createdAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })}</p>
      {sale.customerName && sale.customerName !== "Walk-in customer" && <p>Customer: {sale.customerName}</p>}
      <hr className="my-2 border-dashed border-black/40" />
      {sale.orderItems.map((i, k) => (
        <div key={k} className="mb-1">
          <p>{i.productName}{i.variantName && i.variantName !== "Default" ? ` (${i.variantName})` : ""}</p>
          <p className="flex justify-between"><span>{i.quantity} × {formatKES(Number(i.unitPrice))}</span><span>{formatKES(Number(i.lineTotal))}</span></p>
        </div>
      ))}
      <hr className="my-2 border-dashed border-black/40" />
      <p className="flex justify-between"><span>Subtotal</span><span>{formatKES(Number(sale.subtotal))}</span></p>
      {Number(sale.discountTotal) > 0 && <p className="flex justify-between"><span>Discount{sale.discountCode ? ` (${sale.discountCode})` : ""}</span><span>-{formatKES(Number(sale.discountTotal))}</span></p>}
      {Number(sale.taxTotal) > 0 && <p className="flex justify-between"><span>Tax</span><span>{formatKES(Number(sale.taxTotal))}</span></p>}
      <p className="flex justify-between text-[14px] font-bold"><span>TOTAL</span><span>{formatKES(Number(sale.grandTotal))}</span></p>
      <hr className="my-2 border-dashed border-black/40" />
      <p>Paid by {METHOD[sale.paymentMethod]}{paid?.receiptNumber ? ` · Ref ${paid.receiptNumber}` : ""}</p>
      {sale.paymentMethod === "cash" && sale.cashTendered != null && (
        <>
          <p className="flex justify-between"><span>Cash received</span><span>{formatKES(Number(sale.cashTendered))}</span></p>
          <p className="flex justify-between"><span>Change</span><span>{formatKES(Number(sale.cashChange ?? 0))}</span></p>
        </>
      )}
      <p className="mt-3 text-center">Thank you for shopping with us!</p>
      <p className="text-center">Kenyan-made. Made for your skin.</p>
    </div>
  );
}
