"use client";
import { useEffect, useState } from "react";
import { useAdminSettings } from "@/hooks/use-admin-settings";
import { Button, Field, Input, Skeleton, Textarea } from "@/components/ui/primitives";
import { Card, PageHeader, Toggle } from "@/components/admin/ui";

export default function AdminSettings() {
  const { data, save } = useAdminSettings();
  const [s, setS] = useState<any>(null);
  useEffect(() => { if (data && !s) setS(structuredClone(data)); }, [data, s]);
  if (!s) return <Skeleton className="h-96" />;
  const up = (key: string, patch: Record<string, unknown>) => setS({ ...s, [key]: { ...s[key], ...patch } });
  const hours = s.store.openingHours as { days: string; hours: string }[];

  return (
    <>
      <PageHeader title="Store settings" actions={<Button loading={save.isPending} onClick={() => save.mutate({ store: s.store, payments: s.payments, shipping: s.shipping, tax: s.tax })}>Save all</Button>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-2xl">Store details</h2>
          <Field label="Brand name"><Input value={s.store.brandName} onChange={(e) => up("store", { brandName: e.target.value })} /></Field>
          <Field label="Logo URL"><Input type="url" value={s.store.logoUrl ?? ""} onChange={(e) => up("store", { logoUrl: e.target.value || null })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Store email"><Input type="email" value={s.store.email ?? ""} onChange={(e) => up("store", { email: e.target.value || null })} /></Field>
            <Field label="Phone"><Input value={s.store.phone ?? ""} onChange={(e) => up("store", { phone: e.target.value || null })} /></Field>
          </div>
          <Field label="Physical address"><Textarea rows={2} value={s.store.address} onChange={(e) => up("store", { address: e.target.value })} /></Field>
          <Field label="Currency" hint="Prices are stored in KES."><Input value={s.store.currency} disabled readOnly /></Field>
          <fieldset><legend className="eyebrow">Opening hours</legend>
            <div className="mt-2 space-y-2">{hours.map((h, i) => (
              <div key={i} className="grid grid-cols-2 gap-2"><Input aria-label="Days" value={h.days} onChange={(e) => up("store", { openingHours: hours.map((x, k) => (k === i ? { ...x, days: e.target.value } : x)) })} /><Input aria-label="Hours" value={h.hours} onChange={(e) => up("store", { openingHours: hours.map((x, k) => (k === i ? { ...x, hours: e.target.value } : x)) })} /></div>))}</div>
            <Button type="button" variant="link" onClick={() => up("store", { openingHours: [...hours, { days: "", hours: "" }] })}>Add row</Button></fieldset>
        </Card>
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-2xl">Payment methods</h2>
            <Toggle checked={s.payments.mpesa} onChange={(v) => up("payments", { mpesa: v })} label="M-PESA (requires Daraja credentials on the API server)" />
            <Toggle checked={s.payments.card} onChange={(v) => up("payments", { card: v })} label="Card payments (requires Flutterwave credentials)" />
            <Toggle checked={s.payments.cod} onChange={(v) => up("payments", { cod: v })} label="Cash on delivery (only in zones that allow it, see Shipping)" />
            <p className="text-xs text-muted">Enabling a method here doesn't configure it. Credentials live in the API's environment variables.</p>
          </Card>
          <Card className="space-y-4">
            <h2 className="text-2xl">Shipping</h2>
            <Field label="Free standard-shipping threshold (KES)" hint="Leave empty for none."><Input type="number" min={0} value={s.shipping.freeThreshold ?? ""} onChange={(e) => up("shipping", { freeThreshold: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
            <Toggle checked={s.shipping.pickupEnabled} onChange={(v) => up("shipping", { pickupEnabled: v })} label="Store pickup enabled" />
            <Toggle checked={s.shipping.internationalEnabled} onChange={(v) => up("shipping", { internationalEnabled: v })} label="International shipping enabled" />
          </Card>
          <Card className="space-y-4">
            <h2 className="text-2xl">Tax</h2>
            <Field label="Tax rate (%)" hint="0 for none."><Input type="number" min={0} max={100} step="0.01" value={s.tax.ratePercent} onChange={(e) => up("tax", { ratePercent: Number(e.target.value) })} /></Field>
            <Toggle checked={s.tax.inclusive} onChange={(v) => up("tax", { inclusive: v })} label="Prices already include tax" />
          </Card>
        </div>
      </div>
    </>
  );
}
