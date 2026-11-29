import { round2 } from "./money";

export interface PricedLine { unitPrice: number; quantity: number }

export interface DiscountRule {
  code: string;
  type: "percentage" | "fixed" | "free_shipping";
  value: number;
  minSubtotal: number;
  active: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  timesUsed: number;
}

export type DiscountCheck = { ok: true } | { ok: false; reason: string };

export function validateDiscount(d: DiscountRule, subtotal: number, now = new Date()): DiscountCheck {
  if (!d.active) return { ok: false, reason: "This code is not active." };
  if (d.startsAt && new Date(d.startsAt) > now) return { ok: false, reason: "This code is not valid yet." };
  if (d.expiresAt && new Date(d.expiresAt) < now) return { ok: false, reason: "This code has expired." };
  if (d.usageLimit != null && d.timesUsed >= d.usageLimit) return { ok: false, reason: "This code has reached its usage limit." };
  if (subtotal < d.minSubtotal) return { ok: false, reason: `Minimum purchase of KES ${d.minSubtotal} required.` };
  return { ok: true };
}

export interface Totals {
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  grandTotal: number;
}

export interface TotalsInput {
  lines: PricedLine[];
  discount?: DiscountRule | null;
  shippingFee: number;
  taxRatePercent: number;
  taxInclusive: boolean;
}

/** Single source of truth for order maths. Only the API calls this; the web displays server-computed quotes. */
export function computeTotals(input: TotalsInput): Totals {
  const subtotal = round2(input.lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0));
  let discountTotal = 0;
  let shippingTotal = input.shippingFee;
  const d = input.discount;
  if (d) {
    if (d.type === "percentage") discountTotal = round2(subtotal * (Math.min(d.value, 100) / 100));
    else if (d.type === "fixed") discountTotal = round2(Math.min(d.value, subtotal));
    else if (d.type === "free_shipping") shippingTotal = 0;
  }
  const taxable = Math.max(subtotal - discountTotal, 0);
  let taxTotal = 0;
  if (input.taxRatePercent > 0) {
    taxTotal = input.taxInclusive
      ? round2(taxable - taxable / (1 + input.taxRatePercent / 100))
      : round2(taxable * (input.taxRatePercent / 100));
  }
  const grandTotal = round2(taxable + shippingTotal + (input.taxInclusive ? 0 : taxTotal));
  return { subtotal, discountTotal, shippingTotal: round2(shippingTotal), taxTotal, grandTotal };
}
