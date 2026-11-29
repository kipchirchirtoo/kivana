"use client";
import Link from "next/link";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fmtDateTime, formatKES } from "@/lib/utils";
import type { Order } from "@/types";
import { Skeleton } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { OrderTimeline } from "@/components/checkout/order-timeline";

export default function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: o, isLoading, error } = useQuery({ queryKey: ["order", id], queryFn: async () => (await api<Order>(`/orders/${id}`)).data });
  if (isLoading) return <Skeleton className="h-64" />;
  if (error || !o) return <p className="text-muted">We couldn't find that order. <Link href="/account/orders" className="link-underline">Back to orders</Link></p>;
  const a = o.shippingAddress;
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><Link href="/account/orders" className="text-sm link-underline">← All orders</Link><h2 className="mt-3 text-4xl">{o.orderNumber}</h2><p className="mt-1 text-sm text-muted">Placed {fmtDateTime(o.createdAt)}</p></div>
        <StatusBadge status={o.status} />
      </div>
      <OrderTimeline status={o.status} />
      {o.trackingNumber && <p className="text-sm">Tracking number: <strong>{o.trackingNumber}</strong>{o.carrier ? ` · ${o.carrier}` : ""}</p>}
      <ul className="divide-y divide-line border-y border-line">
        {o.orderItems?.map((i) => <li key={i.id} className="flex justify-between gap-4 py-4"><span>{i.productName} <span className="text-muted">· {i.variantName} × {i.quantity}</span></span><span>{formatKES(i.lineTotal)}</span></li>)}
      </ul>
      <div className="grid gap-10 sm:grid-cols-2">
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatKES(o.subtotal)}</dd></div>
          {o.discountTotal > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>−{formatKES(o.discountTotal)}</dd></div>}
          <div className="flex justify-between"><dt>Shipping</dt><dd>{o.shippingTotal ? formatKES(o.shippingTotal) : "Free"}</dd></div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-medium text-cocoa"><dt>Total</dt><dd>{formatKES(o.grandTotal)}</dd></div>
          <div className="flex justify-between text-muted"><dt>Payment</dt><dd className="">{o.paymentMethod} · {o.paymentStatus}</dd></div>
        </dl>
        <div className="text-sm leading-relaxed"><p className="eyebrow mb-2">{a ? "Delivering to" : "Collect from"}</p>
          {a ? <p>{o.customerName}<br />{a.street} {a.estate}<br />{a.town}, {a.county}<br />{a.phone}</p> : <p>Superior Centre, GM4, Nairobi</p>}</div>
      </div>
    </div>
  );
}
