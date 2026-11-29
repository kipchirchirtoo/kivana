import { describe, expect, it } from "vitest";
import { computeTotals, validateDiscount, type DiscountRule } from "./pricing";
import { normalizeKenyanPhone, parseStkCallback } from "./mpesa";
import { quoteShipping, type ShippingRate, type ShippingZone } from "./shipping";

const disc = (o: Partial<DiscountRule> = {}): DiscountRule => ({
  code: "X", type: "percentage", value: 10, minSubtotal: 0, active: true, timesUsed: 0, ...o,
});

describe("computeTotals", () => {
  const lines = [{ unitPrice: 1000, quantity: 2 }, { unitPrice: 500, quantity: 1 }];
  it("sums subtotal + shipping", () => {
    expect(computeTotals({ lines, shippingFee: 300, taxRatePercent: 0, taxInclusive: true }).grandTotal).toBe(2800);
  });
  it("applies percentage discount", () => {
    const t = computeTotals({ lines, discount: disc(), shippingFee: 0, taxRatePercent: 0, taxInclusive: true });
    expect(t.discountTotal).toBe(250);
    expect(t.grandTotal).toBe(2250);
  });
  it("caps fixed discount at subtotal", () => {
    const t = computeTotals({ lines, discount: disc({ type: "fixed", value: 99999 }), shippingFee: 0, taxRatePercent: 0, taxInclusive: true });
    expect(t.grandTotal).toBe(0);
  });
  it("free shipping discount zeroes shipping", () => {
    const t = computeTotals({ lines, discount: disc({ type: "free_shipping", value: 0 }), shippingFee: 400, taxRatePercent: 0, taxInclusive: true });
    expect(t.shippingTotal).toBe(0);
  });
  it("handles exclusive tax", () => {
    const t = computeTotals({ lines: [{ unitPrice: 1000, quantity: 1 }], shippingFee: 0, taxRatePercent: 16, taxInclusive: false });
    expect(t.taxTotal).toBe(160);
    expect(t.grandTotal).toBe(1160);
  });
  it("handles inclusive tax without changing total", () => {
    const t = computeTotals({ lines: [{ unitPrice: 1160, quantity: 1 }], shippingFee: 0, taxRatePercent: 16, taxInclusive: true });
    expect(t.taxTotal).toBe(160);
    expect(t.grandTotal).toBe(1160);
  });
});

describe("validateDiscount", () => {
  it("rejects expired, inactive, exhausted and below-minimum", () => {
    expect(validateDiscount(disc({ expiresAt: "2000-01-01T00:00:00Z" }), 100).ok).toBe(false);
    expect(validateDiscount(disc({ active: false }), 100).ok).toBe(false);
    expect(validateDiscount(disc({ usageLimit: 1, timesUsed: 1 }), 100).ok).toBe(false);
    expect(validateDiscount(disc({ minSubtotal: 500 }), 100).ok).toBe(false);
    expect(validateDiscount(disc(), 100).ok).toBe(true);
  });
});

describe("mpesa", () => {
  it("normalises phones", () => {
    expect(normalizeKenyanPhone("0712 345 678")).toBe("254712345678");
    expect(normalizeKenyanPhone("+254112345678")).toBe("254112345678");
    expect(normalizeKenyanPhone("12345")).toBeNull();
  });
  it("parses success and failure callbacks", () => {
    const ok = parseStkCallback({ Body: { stkCallback: { MerchantRequestID: "m", CheckoutRequestID: "c", ResultCode: 0, ResultDesc: "ok",
      CallbackMetadata: { Item: [{ Name: "Amount", Value: 100 }, { Name: "MpesaReceiptNumber", Value: "ABC123" }] } } } });
    expect(ok?.receipt).toBe("ABC123");
    expect(ok?.amount).toBe(100);
    const fail = parseStkCallback({ Body: { stkCallback: { CheckoutRequestID: "c", ResultCode: 1032, ResultDesc: "cancelled" } } });
    expect(fail?.resultCode).toBe(1032);
    expect(parseStkCallback({})).toBeNull();
  });
});

describe("quoteShipping", () => {
  const zones: ShippingZone[] = [
    { id: "z1", name: "Nairobi", country: "KE", counties: ["Nairobi"], active: true, codAvailable: true },
    { id: "z2", name: "Kenya", country: "KE", counties: [], active: true, codAvailable: false },
    { id: "z3", name: "World", country: "*", counties: [], active: true, codAvailable: false },
  ];
  const rates: ShippingRate[] = [
    { id: "r1", zoneId: "z1", method: "standard", label: "Std", fee: 300, freeThreshold: null, estimatedDays: "1-2", active: true },
    { id: "r2", zoneId: "z2", method: "standard", label: "Std", fee: 600, freeThreshold: null, estimatedDays: "2-4", active: true },
  ];
  it("prefers county zone, falls back to country", () => {
    expect(quoteShipping(zones, rates, { country: "KE", county: "Nairobi" }, 1000, null)[0].finalFee).toBe(300);
    expect(quoteShipping(zones, rates, { country: "KE", county: "Kisumu" }, 1000, null)[0].finalFee).toBe(600);
  });
  it("applies free shipping threshold", () => {
    expect(quoteShipping(zones, rates, { country: "KE", county: "Nairobi" }, 5000, 5000)[0].finalFee).toBe(0);
  });
  it("returns no options when the zone has no rates", () => {
    expect(quoteShipping(zones, rates, { country: "US" }, 100, null)).toEqual([]);
  });
});
