"use client";
import { useEffect, useRef, useState } from "react";
import { Banknote, CreditCard, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { Button, Dialog, DialogContent, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { usePosCart } from "@/stores/pos";
import type { PosSale } from "./types";

type Method = "cash" | "mpesa" | "card";
interface CreatedSale { orderId: string; orderNumber: string; paymentId: string; status: string; paymentStatus: string; cashChange: number | null }

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

/** Cash / M-PESA / card checkout for a till sale. Nothing is marked paid unless staff confirmed cash/card or Daraja confirmed M-PESA. */
export function PaymentDialog({ open, onClose, total, onDone }: { open: boolean; onClose: () => void; total: number; onDone: (sale: PosSale) => void }) {
  const cart = usePosCart();
  const [method, setMethod] = useState<Method>("cash");
  const [tendered, setTendered] = useState("");
  const [phone, setPhone] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"form" | "waiting" | "failed">("form");
  const [failMsg, setFailMsg] = useState("");
  const [created, setCreated] = useState<CreatedSale | null>(null);
  const key = useRef(newKey());
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPoll = () => { if (poll.current) { clearInterval(poll.current); poll.current = null; } };
  useEffect(() => stopPoll, []);
  useEffect(() => {
    if (open) { setMethod("cash"); setTendered(""); setRef(""); setPhone(cart.customerPhone); setPhase("form"); setCreated(null); setFailMsg(""); key.current = newKey(); }
    else stopPoll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const items = cart.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }));
  const cashNum = Number(tendered) || 0;
  const change = cashNum - total;
  const quick = [...new Set([total, Math.ceil(total / 100) * 100, Math.ceil(total / 500) * 500, Math.ceil(total / 1000) * 1000, Math.ceil(total / 1000) * 1000 + 1000])].filter((n) => n >= total).slice(0, 5);

  const loadSale = async (id: string) => (await api<PosSale>(`/pos/sales/${id}`)).data;

  const submit = async () => {
    setBusy(true);
    try {
      const body = {
        idempotencyKey: key.current, items, discountCode: cart.discountCode || undefined, paymentMethod: method,
        customerName: cart.customerName || undefined, customerPhone: method === "mpesa" ? phone : cart.customerPhone || undefined,
        ...(method === "cash" ? { cashTendered: cashNum } : {}), ...(method === "mpesa" ? { mpesaPhone: phone } : {}), ...(method === "card" ? { cardReference: ref || undefined } : {}),
      };
      const r = (await api<CreatedSale>("/pos/sales", { method: "POST", json: body })).data;
      setCreated(r);
      if (method === "mpesa") { await pushStk(r); return; }
      onDone(await loadSale(r.orderId));
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  const pushStk = async (r: CreatedSale) => {
    try {
      await api("/payments/mpesa/stk-push", { method: "POST", json: { paymentId: r.paymentId, phone } });
    } catch (e) { setFailMsg((e as Error).message); setPhase("failed"); return; }
    setPhase("waiting");
    const started = Date.now();
    stopPoll();
    poll.current = setInterval(async () => {
      try {
        const st = (await api<{ status: string; failureReason: string | null }>(`/payments/${r.paymentId}/status`)).data;
        if (st.status === "succeeded") { stopPoll(); onDone(await loadSale(r.orderId)); }
        else if (st.status === "failed" || st.status === "cancelled") { stopPoll(); setFailMsg(st.failureReason ?? (st.status === "cancelled" ? "The customer cancelled the prompt." : "Payment failed.")); setPhase("failed"); }
        else if (Date.now() - started > 100_000) { stopPoll(); setFailMsg("No confirmation yet. The customer may not have entered their PIN."); setPhase("failed"); }
      } catch { /* transient: keep polling */ }
    }, 3000);
  };

  const cancelSale = async () => {
    stopPoll();
    if (created) await api(`/pos/sales/${created.orderId}/cancel`, { method: "POST" }).catch(() => undefined);
    setCreated(null); setPhase("form"); key.current = newKey();
  };

  const resend = async () => { if (created) { setPhase("waiting"); await pushStk(created); } };

  const tab = (m: Method, label: string, Icon: typeof Banknote) => (
    <button key={m} onClick={() => setMethod(m)} disabled={phase !== "form"}
      className={cn("flex flex-1 flex-col items-center gap-1 rounded-[12px] border px-3 py-3 text-[13px] font-medium transition", method === m ? "border-brand bg-brand/10 text-brand-deep" : "border-line bg-white text-cocoa hover:bg-surface")}>
      <Icon className="h-5 w-5" />{label}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && phase === "form") onClose(); }}>
      <DialogContent title="Take payment" className="left-1/2 top-1/2 w-[min(520px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-[24px] p-6">
        <div className="text-center">
          <p className="eyebrow">Amount due</p>
          <p className="font-serif text-[48px] font-light leading-none">{formatKES(total)}</p>
        </div>

        {phase === "form" && (
          <>
            <div className="mt-6 flex gap-2">{tab("cash", "Cash", Banknote)}{tab("mpesa", "M-PESA", Smartphone)}{tab("card", "Card", CreditCard)}</div>

            {method === "cash" && (
              <div className="mt-5 space-y-3">
                <label className="block text-[12px] font-medium text-muted">Cash received (KES)</label>
                <Input inputMode="numeric" autoFocus value={tendered} onChange={(e) => setTendered(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className="h-14 text-[24px]" />
                <div className="flex flex-wrap gap-2">{quick.map((q) => <button key={q} onClick={() => setTendered(String(q))} className="rounded-full border border-line px-4 py-2 text-[13px] hover:bg-surface">{q === total ? "Exact" : formatKES(q)}</button>)}</div>
                <p className={cn("text-center text-[18px] font-medium", change >= 0 && tendered ? "text-emerald-700" : "text-muted")}>{tendered ? (change >= 0 ? `Change: ${formatKES(change)}` : `Short by ${formatKES(-change)}`) : "Enter the cash received"}</p>
              </div>
            )}

            {method === "mpesa" && (
              <div className="mt-5 space-y-3">
                <label className="block text-[12px] font-medium text-muted">Customer's Safaricom number</label>
                <Input inputMode="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" className="h-14 text-[20px]" />
                <p className="text-[12px] text-muted">An M-PESA prompt is sent to this phone. The sale only completes when Safaricom confirms payment.</p>
              </div>
            )}

            {method === "card" && (
              <div className="mt-5 space-y-3">
                <label className="block text-[12px] font-medium text-muted">Terminal approval / slip reference</label>
                <Input autoFocus value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. approval code" className="h-14" />
                <p className="text-[12px] text-muted">Charge the card on your card terminal first, then confirm here. The reference can only be used once.</p>
              </div>
            )}

            <div className="mt-6 flex gap-2">
              <Button variant="outline" size="lg" className="flex-1" onClick={onClose}>Back</Button>
              <Button size="lg" className="flex-[2]" loading={busy}
                disabled={(method === "cash" && change < 0) || (method === "mpesa" && phone.replace(/\D/g, "").length < 9) || (method === "card" && ref.trim().length < 3)}
                onClick={submit}>{method === "mpesa" ? "Send M-PESA prompt" : method === "card" ? "Confirm card payment" : "Complete sale"}</Button>
            </div>
          </>
        )}

        {phase === "waiting" && (
          <div className="mt-8 text-center">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
            <p className="mt-5 text-[18px] font-medium">Waiting for the customer…</p>
            <p className="mt-1 text-[14px] text-muted">Ask them to check their phone and enter their M-PESA PIN.</p>
            <Button variant="outline" className="mt-6" onClick={cancelSale}>Cancel this sale</Button>
          </div>
        )}

        {phase === "failed" && (
          <div className="mt-8 text-center">
            <p className="text-[18px] font-medium text-red-700">Payment not confirmed</p>
            <p className="mt-1 text-[14px] text-muted">{failMsg}</p>
            <div className="mt-6 flex gap-2">
              <Button variant="outline" className="flex-1" onClick={cancelSale}>Cancel sale</Button>
              <Button className="flex-1" onClick={resend}>Send prompt again</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
