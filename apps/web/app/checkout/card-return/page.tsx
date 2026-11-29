"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useCart } from "@/stores/cart";
import { buttonClass, Spinner } from "@/components/ui/primitives";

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

/** Landing page after the hosted card payment. We ignore the query-string "status" and verify with the provider via our API. */
function Inner() {
  const sp = useSearchParams();
  const clear = useCart((s) => s.clear);
  const txRef = sp.get("tx_ref") ?? "";
  const paymentId = txRef.startsWith("kv_") ? txRef.slice(3) : "";
  const [state, setState] = useState<"checking" | "succeeded" | "failed" | "pending">("checking");

  useEffect(() => {
    if (!paymentId) { setState("failed"); return; }
    let n = 0;
    const run = async () => {
      try {
        const r = await api<{ status: string }>("/payments/card/verify", { method: "POST", json: { paymentId } });
        if (r.data.status === "succeeded") { clear(); setState("succeeded"); return; }
        if (r.data.status === "failed" || r.data.status === "cancelled") { setState("failed"); return; }
      } catch { /* retry */ }
      if (++n < 6) setTimeout(run, 3000); else setState("pending");
    };
    run();
  }, [paymentId, clear]);

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-16 text-center" role="status" aria-live="polite">
      <div className="max-w-lg">
        {state === "checking" && <><Spinner className="mx-auto h-10 w-10" /><h1 className="mt-6 text-4xl">Confirming your payment…</h1></>}
        {state === "succeeded" && <><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" /><h1 className="mt-6 text-5xl">Thank you!</h1><p className="mt-3 text-muted">Your card payment was confirmed.</p></>}
        {state === "failed" && <><XCircle className="mx-auto h-12 w-12 text-red-700" /><h1 className="mt-6 text-4xl">Payment not completed</h1><p className="mt-3 text-muted">Your card was not charged. Your bag is still saved.</p></>}
        {state === "pending" && <><Clock className="mx-auto h-12 w-12 text-amber-700" /><h1 className="mt-6 text-4xl">Still confirming</h1><p className="mt-3 text-muted">We haven't received confirmation yet. Your order will update automatically once the payment is verified.</p></>}
        {state !== "checking" && <div className="mt-8 flex justify-center gap-3"><Link href={state === "failed" ? "/cart" : "/shop"} className={buttonClass({})}>{state === "failed" ? "Back to bag" : "Continue shopping"}</Link><Link href="/track-order" className={buttonClass({ variant: "outline" })}>Track order</Link></div>}
      </div>
    </div>
  );
}
export default function CardReturn() { return <Suspense><Inner /></Suspense>; }
