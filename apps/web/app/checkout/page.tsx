"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Banknote, Check, ChevronDown, CreditCard, Lock, Smartphone, Store, Truck } from "lucide-react";
import { toast } from "sonner";
import { KENYA_COUNTIES, normalizeKenyanPhone, type ShippingMethod } from "@kivana/shared";
import { api, ApiError } from "@/lib/api";
import { cn, formatKES, newIdempotencyKey } from "@/lib/utils";
import { useCart } from "@/stores/cart";
import { useMe, usePublicSettings, useQuote } from "@/hooks/use-api";
import type { Address } from "@/types";
import { Button, buttonClass, Field, Input, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { OrderSummary } from "@/components/checkout/order-summary";
import { PaymentProgress, type PaidOrder } from "@/components/checkout/payment-progress";
import { ChoiceCard, CodeForm, FreeShipBar, TrustRow } from "@/components/checkout/ui";
import { Assurances, BrandRail, PhotoCard } from "@/components/checkout/extras";
import { useQuery } from "@tanstack/react-query";

const COUNTRIES = [["KE", "Kenya"], ["UG", "Uganda"], ["TZ", "Tanzania"], ["RW", "Rwanda"], ["GB", "United Kingdom"], ["US", "United States"], ["AE", "United Arab Emirates"], ["ZA", "South Africa"]];

const customerSchema = z.object({
  fullName: z.string().min(2, "Please enter your full name"),
  email: z.string().email("Enter a valid email address"),
  phone: z.string().min(9, "Enter a valid phone number"),
  country: z.string().length(2),
});
const addressSchema = z.object({
  fullName: z.string().min(2, "Required"), phone: z.string().min(9, "Required"),
  county: z.string().min(1, "Select a county / region"), town: z.string().min(2, "Enter your town or city"),
  estate: z.string().optional(), street: z.string().optional(), postalCode: z.string().optional(), instructions: z.string().max(500).optional(),
});
type CustomerForm = z.infer<typeof customerSchema>;
type AddressForm = z.infer<typeof addressSchema>;
type Step = 1 | 2 | 3 | 4 | 5;
const STEPS = ["Information", "Delivery", "Shipping", "Payment", "Confirmation"];

const inp = "!h-12";

/** Progress track: a line that fills as you move on, with numbered dots (ticks when done). */
function Stepper({ step }: { step: Step }) {
  return (
    <nav aria-label="Checkout progress" className="mt-8">
      <div className="relative">
        <div aria-hidden className="absolute left-4 right-4 top-4 h-px bg-line" />
        <div aria-hidden className="absolute left-4 top-4 h-px bg-brand transition-all duration-700 ease-phia" style={{ width: `calc((100% - 2rem) * ${(step - 1) / (STEPS.length - 1)})` }} />
        <ol className="relative flex justify-between">
          {STEPS.map((s, i) => {
            const n = (i + 1) as Step;
            const done = n < step, cur = n === step;
            return (
              <li key={s} aria-current={cur ? "step" : undefined} className="flex w-16 flex-col items-center gap-2 sm:w-24">
                <span className={cn("flex h-8 w-8 items-center justify-center rounded-full border text-[12px] font-medium transition duration-500 ease-phia",
                  done ? "border-brand bg-brand text-white" : cur ? "border-brand bg-white text-brand shadow-[0_0_0_4px_rgba(123,92,196,0.15)]" : "border-line bg-white text-muted")}>
                  {done ? <Check className="h-4 w-4" /> : n}
                </span>
                <span className={cn("text-center text-[11px] leading-tight tracking-[0.02em] sm:text-[12px]", cur ? "font-medium text-cocoa" : "hidden text-muted sm:block")}>{s}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

const Heading = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <div className="mb-7">
    <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Step {n} of 4</p>
    <h2 className="mt-2 font-serif text-[36px] font-light leading-none tracking-[-0.01em] md:text-[44px]">{children}</h2>
  </div>
);

function CheckoutInner() {
  const sp = useSearchParams();
  const lines = useCart((s) => s.lines);
  const clear = useCart((s) => s.clear);
  const { data: me } = useMe();
  const { data: settings } = usePublicSettings();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [step, setStep] = useState<Step>(1);
  const [customer, setCustomer] = useState<CustomerForm | null>(null);
  const [address, setAddress] = useState<AddressForm | null>(null);
  const [shipping, setShipping] = useState<ShippingMethod>("standard");
  const [payMethod, setPayMethod] = useState<"mpesa" | "card" | "cod">("mpesa");
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [code, setCode] = useState((sp.get("code") ?? "").toUpperCase());
  const [placing, setPlacing] = useState(false);
  const [order, setOrder] = useState<PaidOrder | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const idem = useRef(newIdempotencyKey());

  const country = customer?.country ?? "KE";
  const isPickup = shipping === "pickup";
  const { data: quote, isFetching } = useQuote({ country, county: isPickup ? "Nairobi" : address?.county, shippingMethod: shipping, discountCode: code });
  const { data: saved } = useQuery({ queryKey: ["addresses"], enabled: !!me, queryFn: async () => (await api<Address[]>("/customers/me/addresses")).data });

  const cform = useForm<CustomerForm>({ resolver: zodResolver(customerSchema), defaultValues: { country: "KE" } });
  const aform = useForm<AddressForm>({ resolver: zodResolver(addressSchema) });
  useEffect(() => { if (me) cform.reset({ fullName: me.fullName ?? "", email: me.email, phone: me.phone ?? "", country: "KE" }, { keepDirtyValues: true }); }, [me]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mounted) return <div className="container-page py-16"><Skeleton className="h-96" /></div>;
  if (order) return <PaymentProgress order={order} onPaid={() => clear()} />;
  if (lines.length === 0) {
    return (
      <div className="container-page flex min-h-[55vh] flex-col items-center justify-center py-20 text-center animate-fade-up">
        <h1 className="text-[48px] font-light leading-none md:text-[64px]">Your bag is <em>empty</em></h1>
        <p className="mt-4 text-muted">Add something you love before checking out.</p>
        <Link href="/shop" className={buttonClass({ size: "lg", className: "mt-8" })}>Shop now</Link>
      </div>
    );
  }

  const intl = !!settings?.shipping.internationalEnabled;
  const options = quote?.shippingOptions ?? [];
  const selected = quote?.selectedShipping;
  const payments = settings?.payments ?? { mpesa: true, card: false, cod: false };
  const stockProblem = quote?.issues[0]?.message;
  const subtotal = quote?.subtotal ?? lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);

  async function place() {
    if (!customer) return;
    setPlacing(true);
    try {
      const phone = payMethod === "mpesa" ? (mpesaPhone || customer.phone) : undefined;
      if (payMethod === "mpesa" && !normalizeKenyanPhone(phone!)) { toast.error("Enter a valid Safaricom number, e.g. 0712 345 678"); return; }
      const res = await api<{ orderId: string; orderNumber: string; paymentId: string; paymentMethod: string; grandTotal: number }>("/checkout", {
        method: "POST",
        json: {
          items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
          customer, shippingMethod: shipping, paymentMethod: payMethod, discountCode: code || undefined,
          address: isPickup ? undefined : { ...address, country: customer.country }, idempotencyKey: idem.current, mpesaPhone: phone,
        },
      });
      const o = res.data;
      if (payMethod === "card") {
        const init = await api<{ redirectUrl: string }>("/payments/card/initialize", { method: "POST", json: { paymentId: o.paymentId } });
        window.location.href = init.data.redirectUrl;
        return;
      }
      setOrder({ ...o, phone, method: payMethod });
      setStep(5);
    } catch (e) {
      const err = e as ApiError;
      toast.error(err.message);
      if (err.code === "OUT_OF_STOCK") idem.current = newIdempotencyKey();
    } finally { setPlacing(false); }
  }

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[380px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.25),transparent_65%)]" />
      <div className="container-page relative py-10 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.12em] text-muted"><Lock className="h-3.5 w-3.5" />Secure checkout</p>
            <h1 className="mt-2 animate-fade-up text-[48px] font-light leading-none md:text-[72px]">Check<em>out</em></h1>
          </div>
          <Link href="/cart" className="link-underline text-[14px]">← Back to bag</Link>
        </div>
        <Stepper step={step} />

        {/* mobile summary toggle */}
        <button type="button" onClick={() => setShowSummary((s) => !s)} aria-expanded={showSummary} className="mt-8 flex w-full items-center justify-between rounded-[12px] border border-line bg-white px-4 py-3.5 text-[14px] lg:hidden">
          <span className="flex items-center gap-2 text-brand-deep">{showSummary ? "Hide" : "Show"} order summary<ChevronDown className={cn("h-4 w-4 transition", showSummary && "rotate-180")} /></span>
          <span className="font-medium">{quote ? formatKES(quote.grandTotal) : ""}</span>
        </button>

        <div className="mt-6 grid gap-8 lg:mt-12 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
          <div key={step} className="animate-fade-up rounded-[24px] border border-line bg-white p-6 shadow-shallow sm:p-10 lg:order-1">
            {stockProblem && <p role="alert" className="mb-6 rounded-[12px] border border-red-200 bg-red-50 p-4 text-[14px] text-red-800">{stockProblem} <Link href="/cart" className="underline">Update your bag</Link></p>}

            {step === 1 && (
              <form onSubmit={cform.handleSubmit((v) => { setCustomer(v); aform.setValue("fullName", aform.getValues("fullName") || v.fullName); aform.setValue("phone", aform.getValues("phone") || v.phone); setStep(2); })} className="space-y-5" noValidate>
                <Heading n={1}>Your <em>information</em></Heading>
                {!me && <p className="-mt-3 text-[14px] text-muted">Have an account? <Link href="/account/login?next=/checkout" className="link-underline text-cocoa">Sign in</Link> or continue as a guest.</p>}
                <Field label="Full name" error={cform.formState.errors.fullName?.message}><Input className={inp} autoComplete="name" {...cform.register("fullName")} /></Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Email" error={cform.formState.errors.email?.message}><Input className={inp} type="email" autoComplete="email" {...cform.register("email")} /></Field>
                  <Field label="Phone number" error={cform.formState.errors.phone?.message}><Input className={inp} type="tel" autoComplete="tel" placeholder="0712 345 678" {...cform.register("phone")} /></Field>
                </div>
                <Field label="Country"><Select className={inp} {...cform.register("country")}>{COUNTRIES.filter(([c]) => c === "KE" || intl).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
                <Button type="submit" size="lg" className="w-full sm:w-auto">Continue to delivery</Button>
              </form>
            )}

            {step === 2 && customer && (
              <form onSubmit={aform.handleSubmit((v) => { setAddress(v); setShipping("standard"); setStep(3); })} className="space-y-5" noValidate>
                <Heading n={2}>Delivery <em>address</em></Heading>
                {saved && saved.length > 0 && (
                  <Field label="Use a saved address"><Select className={inp} defaultValue="" onChange={(e) => { const a = saved.find((s) => s.id === e.target.value); if (a) aform.reset({ fullName: a.fullName, phone: a.phone, county: a.county ?? "", town: a.town, estate: a.estate ?? "", street: a.street ?? "", postalCode: a.postalCode ?? "", instructions: a.instructions ?? "" }); }}>
                    <option value="">Select…</option>{saved.map((a) => <option key={a.id} value={a.id}>{a.label || a.town} · {a.street || a.estate}</option>)}</Select></Field>
                )}
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Recipient name" error={aform.formState.errors.fullName?.message}><Input className={inp} {...aform.register("fullName")} /></Field>
                  <Field label="Recipient phone" error={aform.formState.errors.phone?.message}><Input className={inp} type="tel" {...aform.register("phone")} /></Field>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label={country === "KE" ? "County" : "State / region"} error={aform.formState.errors.county?.message}>
                    {country === "KE" ? <Select className={inp} {...aform.register("county")}><option value="">Select county</option>{KENYA_COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select> : <Input className={inp} {...aform.register("county")} />}
                  </Field>
                  <Field label="Town / city" error={aform.formState.errors.town?.message}><Input className={inp} {...aform.register("town")} /></Field>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Estate"><Input className={inp} {...aform.register("estate")} /></Field>
                  <Field label="Street / building"><Input className={inp} {...aform.register("street")} /></Field>
                </div>
                <Field label="Postal code (if applicable)" className="sm:max-w-[50%]"><Input className={inp} {...aform.register("postalCode")} /></Field>
                <Field label="Delivery instructions"><Textarea placeholder="Gate colour, landmark, call on arrival…" {...aform.register("instructions")} /></Field>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setStep(1)}>Back</Button>
                  <Button type="submit" size="lg">Continue to shipping</Button>
                  {settings?.shipping.pickupEnabled && country === "KE" && <Button type="button" variant="link" onClick={() => { setShipping("pickup"); setAddress(null); setStep(3); }}>Collect from our store instead</Button>}
                </div>
              </form>
            )}

            {step === 3 && customer && (
              <div className="space-y-5">
                <Heading n={3}>Shipping <em>method</em></Heading>
                {!address && !isPickup && <p className="text-[14px] text-red-700">Delivery address is missing.</p>}
                {options.length === 0 && !isFetching && <p role="alert" className="rounded-[12px] border border-amber-200 bg-amber-50 p-4 text-[14px] text-amber-900">We don't deliver to this location yet. {country === "KE" ? "Please check your county or choose store pickup." : "International shipping is not available."}</p>}
                <div role="radiogroup" className="space-y-3">
                  {options.map((o) => (
                    <ChoiceCard key={o.id} name="ship" checked={shipping === o.method} onChange={() => setShipping(o.method)} title={o.label} body={o.estimatedDays ?? undefined}
                      icon={o.method === "pickup" ? <Store className="h-5 w-5" /> : <Truck className="h-5 w-5" />} right={o.finalFee === 0 ? <span className="text-emerald-700">Free</span> : formatKES(o.finalFee)} />
                  ))}
                </div>
                {isPickup && settings && <p className="rounded-[12px] bg-surface p-4 text-[13px] leading-[20px] text-muted">Pick up at {settings.store.address} · {settings.store.openingHours.map((h) => `${h.days}: ${h.hours}`).join(" · ")}. We'll let you know when your order is ready.</p>}
                <div className="flex flex-wrap gap-3 pt-2">
                  <Button variant="ghost" onClick={() => setStep(isPickup && !address ? 1 : 2)}>Back</Button>
                  <Button size="lg" disabled={!selected} onClick={() => { setPayMethod(payments.mpesa ? "mpesa" : payments.card ? "card" : "cod"); setStep(4); }}>Continue to payment</Button>
                </div>
              </div>
            )}

            {step === 4 && customer && (
              <div className="space-y-6">
                <Heading n={4}><em>Payment</em></Heading>
                <div role="radiogroup" className="space-y-3">
                  {payments.mpesa && <ChoiceCard name="pay" checked={payMethod === "mpesa"} onChange={() => setPayMethod("mpesa")} icon={<Smartphone className="h-5 w-5" />} title="M-PESA" body="Pay with an STK push sent to your phone." />}
                  {payments.card && <ChoiceCard name="pay" checked={payMethod === "card"} onChange={() => setPayMethod("card")} icon={<CreditCard className="h-5 w-5" />} title="Card" body="Secure hosted payment page. We never see or store your card details." />}
                  {payments.cod && quote?.codAvailable && <ChoiceCard name="pay" checked={payMethod === "cod"} onChange={() => setPayMethod("cod")} icon={<Banknote className="h-5 w-5" />} title="Cash on delivery" body="Pay when your order arrives." />}
                  {!payments.mpesa && !payments.card && !(payments.cod && quote?.codAvailable) && <p className="text-[14px] text-red-700">No payment methods are currently available. Please contact us.</p>}
                </div>
                {payMethod === "mpesa" && (
                  <Field label="M-PESA phone number" hint="You'll get a prompt on this number to enter your M-PESA PIN."><Input className={inp} type="tel" inputMode="tel" placeholder="0712 345 678" defaultValue={customer.phone} onChange={(e) => setMpesaPhone(e.target.value)} /></Field>
                )}
                <div className="flex flex-wrap gap-3 pt-2">
                  <Button variant="ghost" onClick={() => setStep(3)}>Back</Button>
                  <Button size="lg" className="flex-1 sm:flex-none" loading={placing} disabled={!selected || !!stockProblem || !quote} onClick={place}>
                    <Lock className="h-4 w-4" />{payMethod === "cod" ? "Place order" : payMethod === "card" ? "Continue to secure payment" : `Pay ${quote ? formatKES(quote.grandTotal) : ""} with M-PESA`}
                  </Button>
                </div>
                <TrustRow className="pt-2" />
              </div>
            )}
          </div>

          <div className={cn("h-fit lg:sticky lg:top-28 lg:order-2 lg:block", !showSummary && "hidden", "order-first")}>
          <div className="hidden lg:block"><PhotoCard /></div>
          <aside aria-label="Order summary" className="rounded-[24px] border border-line bg-white p-6 shadow-float sm:p-8">
            <h2 className="font-serif text-[30px] font-light leading-none">Order <em>summary</em></h2>
            <div className={isFetching ? "opacity-60 transition" : "transition"}><OrderSummary quote={quote} items /></div>
            {step < 5 && <div className="mt-6"><CodeForm applied={quote?.discountApplied ?? null} error={code ? quote?.discountError : null} onApply={setCode} onClear={() => setCode("")} initial={code} /></div>}
            <FreeShipBar subtotal={subtotal} className="mt-5" />
          </aside>
          </div>
        </div>
        <Assurances />
      </div>
      <div className="pb-16"><BrandRail /></div>
    </div>
  );
}

export default function CheckoutPage() {
  return <Suspense fallback={<div className="container-page py-16"><Skeleton className="h-96" /></div>}><CheckoutInner /></Suspense>;
}
