"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Clock, Smartphone, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { Button, buttonClass, Spinner } from "@/components/ui/primitives";
import { Confetti } from "./extras";

const tones = { ok: "bg-emerald-50 text-emerald-700", wait: "bg-brand/10 text-brand", warn: "bg-amber-50 text-amber-700", bad: "bg-red-50 text-red-700" } as const;
function Badge({ tone, pulse, children }: { tone: keyof typeof tones; pulse?: boolean; children: React.ReactNode }) {
  return (
    <span className="relative mx-auto flex h-20 w-20 items-center justify-center">
      {pulse && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-brand/15" />}
      <span className={`relative flex h-20 w-20 items-center justify-center rounded-full animate-scale-in ${tones[tone]}`}>{children}</span>
    </span>
  );
}
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.3),transparent_60%),radial-gradient(ellipse_at_85%_90%,rgba(228,96,143,0.1),transparent_50%)]" />
      <div className="container-page relative flex min-h-[64vh] items-center justify-center py-14">
        <div className="w-full max-w-lg animate-scale-in rounded-[24px] border border-line bg-white p-8 text-center shadow-float sm:p-12">{children}</div>
      </div>
    </div>
  );
}

export interface PaidOrder { orderId: string; orderNumber: string; paymentId: string; grandTotal: number; method: string; phone?: string }
type Phase = "sending" | "waiting" | "succeeded" | "failed" | "cancelled" | "timeout" | "placed";

const POLL_MS = 3000;
const GIVE_UP_MS = 120_000;

/** Shows real payment state. Success is only ever reported when the server says the payment succeeded. */
export function PaymentProgress({ order, onPaid }: { order: PaidOrder; onPaid: () => void }) {
  const [phase, setPhase] = useState<Phase>(order.method === "mpesa" ? "sending" : "placed");
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(0);
  const sent = useRef(false);
  const paid = useRef(false);

  const push = useCallback(async () => {
    setPhase("sending"); setMessage(null);
    try {
      const r = await api<{ status: string }>("/payments/mpesa/stk-push", { method: "POST", json: { paymentId: order.paymentId, phone: order.phone } });
      if (r.data.status === "succeeded") { setPhase("succeeded"); return; }
      started.current = Date.now(); setPhase("waiting");
    } catch (e) { setMessage((e as Error).message); setPhase("failed"); }
  }, [order.paymentId, order.phone]);

  useEffect(() => { if (order.method === "mpesa" && !sent.current) { sent.current = true; push(); } }, [order.method, push]);

  useEffect(() => {
    if (phase !== "waiting") return;
    const t = setInterval(async () => {
      try {
        const r = await api<{ status: string; failureReason: string | null }>(`/payments/${order.paymentId}/status`);
        const s = r.data.status;
        if (s === "succeeded") setPhase("succeeded");
        else if (s === "cancelled") { setPhase("cancelled"); setMessage("The M-PESA request was cancelled."); }
        else if (s === "failed") { setPhase("failed"); setMessage(r.data.failureReason ?? "The payment did not go through."); }
        else if (Date.now() - started.current > GIVE_UP_MS) setPhase("timeout");
      } catch { /* transient: keep polling */ }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [phase, order.paymentId]);

  useEffect(() => { if ((phase === "succeeded" || phase === "placed") && !paid.current) { paid.current = true; onPaid(); } }, [phase, onPaid]);

  const Shell = ({ children }: { children: React.ReactNode }) => (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.3),transparent_60%),radial-gradient(ellipse_at_85%_70%,rgba(228,96,143,0.1),transparent_50%)]" />
      <div className="container-page relative flex min-h-[70vh] items-center justify-center py-14">
        <div role="status" aria-live="polite" className="w-full max-w-[520px] animate-scale-in rounded-[24px] border border-line bg-white p-8 text-center shadow-float sm:p-12">{children}</div>
      </div>
    </div>
  );
  const Chip = () => (
    <p className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 font-mono text-[12px] tracking-[0.06em] text-brand-deep">Order {order.orderNumber}<span className="text-muted">·</span>{formatKES(order.grandTotal)}</p>
  );
  const Icon = ({ tone, children }: { tone: "green" | "amber" | "red" | "brand"; children: React.ReactNode }) => (
    <span className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${{ green: "bg-emerald-50 text-emerald-700 shadow-[0_0_0_10px_rgba(16,185,129,0.08)]", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-700", brand: "bg-brand/10 text-brand" }[tone]}`}>{children}</span>
  );

  return (
    <Shell>
      {(phase === "succeeded" || phase === "placed") && <Confetti />}
      {(phase === "sending" || phase === "waiting") && (
        <>
          <Icon tone="brand">{phase === "waiting" ? <Smartphone className="h-9 w-9 animate-pulse" /> : <Spinner className="h-9 w-9" />}</Icon>
          <h1 className="mt-7 text-[40px] font-light leading-none">{phase === "sending" ? <>Sending <em>request</em>…</> : <>Check your <em>phone</em></>}</h1>
          <p className="mt-4 text-[15px] leading-[24px] text-muted">{phase === "waiting" ? `Enter your M-PESA PIN to pay ${formatKES(order.grandTotal)}. We will confirm here as soon as Safaricom does.` : "Contacting M-PESA."}</p>
          <Chip />
          {phase === "waiting" && <p className="mt-6 text-[12px] text-muted">Do not close this page. This can take up to a minute.</p>}
        </>
      )}
      {phase === "succeeded" && (
        <>
          <Icon tone="green"><CheckCircle2 className="h-10 w-10" /></Icon>
          <h1 className="mt-7 text-[52px] font-light leading-none">Thank <em>you!</em></h1>
          <p className="mt-4 text-[15px] leading-[24px] text-muted">Payment received. A confirmation is on its way to your email, and we will start preparing your order.</p>
          <Chip />
          <Links />
        </>
      )}
      {phase === "placed" && (
        <>
          <Icon tone="green"><CheckCircle2 className="h-10 w-10" /></Icon>
          <h1 className="mt-7 text-[48px] font-light leading-none">Order <em>placed</em></h1>
          <p className="mt-4 text-[15px] leading-[24px] text-muted">Your order is confirmed. You will pay {formatKES(order.grandTotal)} on delivery.</p>
          <Chip />
          <Links />
        </>
      )}
      {(phase === "failed" || phase === "cancelled" || phase === "timeout") && (
        <>
          <Icon tone={phase === "timeout" ? "amber" : "red"}>{phase === "timeout" ? <Clock className="h-9 w-9" /> : <XCircle className="h-9 w-9" />}</Icon>
          <h1 className="mt-7 text-[38px] font-light leading-[1.05]">{phase === "timeout" ? <>Still waiting for <em>payment</em></> : phase === "cancelled" ? <>Payment <em>cancelled</em></> : <>Payment not <em>completed</em></>}</h1>
          <p className="mt-4 text-[15px] leading-[24px] text-muted">{message ?? (phase === "timeout" ? "We have not received confirmation yet. If you paid, it will update automatically; otherwise you can try again." : "Your order is saved but unpaid.")}</p>
          <Chip />
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => { toast.message("Sending a new request…"); push(); }}>Try again</Button>
            <Link href="/track-order" className={buttonClass({ variant: "outline", size: "lg" })}>Track order</Link>
          </div>
        </>
      )}
    </Shell>
  );
}

function Links() {
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      <Link href="/shop" className={buttonClass({ size: "lg" })}>Continue shopping</Link>
      <Link href="/track-order" className={buttonClass({ variant: "outline", size: "lg" })}>Track order</Link>
    </div>
  );
}
