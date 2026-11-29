"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { ORDER_TRANSITIONS, type OrderStatus } from "@kivana/shared";
import { api } from "@/lib/api";
import { fmtDateTime, formatKES, STATUS_LABEL } from "@/lib/utils";
import type { Order } from "@/types";
import { Button, buttonClass, ConfirmDialog, Dialog, DialogContent, Field, Input, Skeleton, Textarea } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card, PageHeader, Toggle } from "@/components/admin/ui";

export default function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: o, isLoading } = useQuery({ queryKey: ["admin", "order", id], queryFn: async () => (await api<Order>(`/admin/orders/${id}`)).data });
  const [tracking, setTracking] = useState("");
  const [carrier, setCarrier] = useState("");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<OrderStatus | null>(null);
  const [refund, setRefund] = useState(false);
  const [rf, setRf] = useState({ amount: "", restock: true, manual: false });
  useEffect(() => { if (o) { setTracking(o.trackingNumber ?? ""); setCarrier(o.carrier ?? ""); } }, [o]);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "order", id] }); qc.invalidateQueries({ queryKey: ["admin", "orders"] }); };
  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) => api(`/admin/orders/${id}`, { method: "PATCH", json: body }),
    onSuccess: () => { toast.success("Order updated"); setConfirm(null); setNote(""); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const doRefund = useMutation({
    mutationFn: () => api(`/admin/orders/${id}/refund`, { method: "POST", json: { amount: rf.amount ? Number(rf.amount) : undefined, restock: rf.restock, manualPayoutConfirmed: rf.manual } }),
    onSuccess: () => { toast.success("Refund recorded"); setRefund(false); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading || !o) return <Skeleton className="h-96" />;
  const next = ORDER_TRANSITIONS[o.status as OrderStatus].filter((s) => s !== "refunded");
  const a = o.shippingAddress;
  const successPay = o.payments?.find((p) => p.status === "succeeded");
  const canRefund = !!successPay && ["paid", "processing", "shipped", "delivered"].includes(o.status);
  const needsManual = confirm === "paid" && o.paymentMethod !== "cod" && o.payments?.[0]?.status !== "succeeded";

  return (
    <>
      <PageHeader title={o.orderNumber} subtitle={`Placed ${fmtDateTime(o.createdAt)}`}
        actions={<><a href={`/api/admin/orders/${id}/invoice`} target="_blank" rel="noopener" className={buttonClass({ variant: "outline", size: "sm" })}><Printer className="h-4 w-4" />Invoice</a><Link href="/admin/orders" className={buttonClass({ variant: "ghost", size: "sm" })}>All orders</Link></>} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center gap-3"><StatusBadge status={o.status} /><span className="text-sm text-muted">Payment:</span><StatusBadge status={o.paymentStatus} /><span className="text-xs text-muted">{o.paymentMethod}</span></div>
            <div className="mt-5 flex flex-wrap gap-2">
              {next.map((s) => <Button key={s} size="sm" variant={s === "cancelled" ? "danger" : "primary"} onClick={() => setConfirm(s)}>{s === "paid" ? "Confirm payment" : s === "cancelled" ? "Cancel order" : `Mark ${STATUS_LABEL[s].toLowerCase()}`}</Button>)}
              {canRefund && <Button size="sm" variant="outline" onClick={() => { setRf({ amount: String(successPay!.amount), restock: true, manual: false }); setRefund(true); }}>Refund…</Button>}
              {next.length === 0 && !canRefund && <p className="text-sm text-muted">No further actions available.</p>}
            </div>
          </Card>
          <Card>
            <h2 className="text-2xl">Items</h2>
            <ul className="mt-3 divide-y divide-line text-sm">{o.orderItems?.map((i) => <li key={i.id} className="flex justify-between gap-4 py-3"><span>{i.productName} <span className="text-muted">· {i.variantName} · {i.sku} × {i.quantity}</span></span><span>{formatKES(i.lineTotal)}</span></li>)}</ul>
            <dl className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatKES(o.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Discount {o.discountCode && `(${o.discountCode})`}</dt><dd>−{formatKES(o.discountTotal)}</dd></div>
              <div className="flex justify-between"><dt>Shipping</dt><dd>{formatKES(o.shippingTotal)}</dd></div>
              <div className="flex justify-between"><dt>Tax</dt><dd>{formatKES(o.taxTotal)}</dd></div>
              <div className="flex justify-between text-base font-medium text-cocoa"><dt>Total</dt><dd>{formatKES(o.grandTotal)}</dd></div>
            </dl>
          </Card>
          <Card>
            <h2 className="text-2xl">Payments</h2>
            <ul className="mt-3 divide-y divide-line text-sm">{o.payments?.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span className="">{p.method}{p.receiptNumber && <span className="ml-2 normal-case text-muted">Ref {p.receiptNumber}</span>}{p.failureReason && <span className="ml-2 normal-case text-red-700">{p.failureReason}</span>}</span><span className="flex items-center gap-3">{formatKES(p.amount)}<StatusBadge status={p.status} /></span></li>)}</ul>
          </Card>
          <Card>
            <h2 className="text-2xl">Internal notes &amp; history</h2>
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) patch.mutate({ note }); }}>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add an internal note" aria-label="Internal note" /><Button type="submit" variant="soft" loading={patch.isPending}>Add</Button>
            </form>
            <ul className="mt-4 space-y-2 text-sm">{[...(o.orderNotes ?? [])].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((n) => <li key={n.id}><span className="text-xs text-muted">{fmtDateTime(n.createdAt)}</span><br />{n.body}</li>)}</ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card><h2 className="text-2xl">Customer</h2><p className="mt-3 text-sm leading-relaxed">{o.customerName}<br />{o.customerEmail}<br />{o.customerPhone}</p></Card>
          <Card><h2 className="text-2xl">{a ? "Delivery" : "Store pickup"}</h2>
            {a ? <p className="mt-3 text-sm leading-relaxed">{a.fullName}<br />{a.street} {a.estate}<br />{a.town}, {a.county} {a.postalCode}<br />{a.phone}{a.instructions && <><br /><em className="text-muted">“{a.instructions}”</em></>}</p> : <p className="mt-3 text-sm">Customer collects from Superior Centre, GM4.</p>}
            <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); patch.mutate({ trackingNumber: tracking || null, carrier: carrier || null }); }}>
              <Field label="Tracking number"><Input value={tracking} onChange={(e) => setTracking(e.target.value)} /></Field>
              <Field label="Carrier / courier"><Input value={carrier} onChange={(e) => setCarrier(e.target.value)} /></Field>
              <Button type="submit" size="sm" variant="soft" loading={patch.isPending}>Save shipping details</Button>
            </form>
          </Card>
        </div>
      </div>

      <ConfirmDialog open={!!confirm} onOpenChange={(v) => { if (!v) setConfirm(null); }}
        title={confirm === "cancelled" ? "Cancel this order?" : confirm === "paid" ? "Confirm payment?" : `Mark as ${confirm ? STATUS_LABEL[confirm].toLowerCase() : ""}?`}
        description={confirm === "cancelled" ? "Stock will be restored and any unused discount released. This can't be undone." : needsManual ? "The payment provider hasn't confirmed this payment. Only continue if you've verified the money was received." : "The customer's order status will update."}
        confirmLabel="Confirm" danger={confirm === "cancelled"} loading={patch.isPending}
        onConfirm={() => confirm && patch.mutate({ status: confirm, ...(needsManual ? { confirmManualPayment: true } : {}) })} />

      <Dialog open={refund} onOpenChange={setRefund}>
        <DialogContent title="Refund order" description={successPay?.method === "card" ? "The card provider will be asked to refund this payment." : "Send the money back via M-PESA / cash first, then confirm here to record it."}>
          <div className="mt-5 space-y-4">
            <Field label="Amount (KES)"><Input type="number" min={1} max={successPay?.amount} value={rf.amount} onChange={(e) => setRf({ ...rf, amount: e.target.value })} /></Field>
            <Toggle checked={rf.restock} onChange={(v) => setRf({ ...rf, restock: v })} label="Return items to stock" />
            {successPay?.method !== "card" && <Toggle checked={rf.manual} onChange={(v) => setRf({ ...rf, manual: v })} label="I have paid this refund out to the customer" />}
            <div className="flex justify-end gap-3"><Button variant="ghost" onClick={() => setRefund(false)}>Cancel</Button><Button variant="danger" loading={doRefund.isPending} onClick={() => doRefund.mutate()}>Record refund</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
