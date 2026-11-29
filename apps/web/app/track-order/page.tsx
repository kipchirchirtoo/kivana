"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { fmtDateTime, formatKES } from "@/lib/utils";
import { Button, Field, Input } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { OrderTimeline } from "@/components/checkout/order-timeline";

interface Tracked { orderNumber: string; status: string; paymentStatus: string; trackingNumber: string | null; carrier: string | null; createdAt: string; grandTotal: number; orderItems: { productName: string; variantName: string; quantity: number }[] }

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [o, setO] = useState<Tracked | null>(null);
  return (
    <div className="container-page max-w-2xl py-16 lg:py-24">
      <p className="eyebrow">Orders</p><h1 className="mt-2 text-5xl">Track your order</h1>
      <p className="mt-4 text-muted">Enter your order number (e.g. KV-1001) and the email you used at checkout.</p>
      <form className="mt-8 grid gap-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setO(null);
        try { setO((await api<Tracked>("/orders/track", { method: "POST", json: { orderNumber, email } })).data); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
      }}>
        <Field label="Order number"><Input required value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="KV-1001" /></Field>
        <Field label="Email"><Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Button type="submit" loading={busy} className="h-11">Track</Button>
      </form>
      {o && (
        <div className="mt-12 space-y-8 border-t border-line pt-10">
          <div className="flex items-center justify-between"><h2 className="text-3xl">{o.orderNumber}</h2><StatusBadge status={o.status} /></div>
          <OrderTimeline status={o.status} />
          {o.trackingNumber && <p className="text-sm">Tracking number: <strong>{o.trackingNumber}</strong>{o.carrier ? ` · ${o.carrier}` : ""}</p>}
          <ul className="divide-y divide-line border-y border-line text-sm">{o.orderItems.map((i, k) => <li key={k} className="py-3">{i.productName} <span className="text-muted">· {i.variantName} × {i.quantity}</span></li>)}</ul>
          <p className="text-sm text-muted">Placed {fmtDateTime(o.createdAt)} · Total {formatKES(o.grandTotal)}</p>
        </div>
      )}
    </div>
  );
}
