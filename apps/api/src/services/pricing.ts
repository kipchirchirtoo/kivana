import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeTotals, normalizeKenyanPhone, quoteShipping, validateDiscount,
  type DiscountRule, type ShippingMethod, type ShippingOption, type ShippingRate, type ShippingZone, type Totals,
} from "@kivana/shared";
import { badRequest } from "../utils/errors";
import { num } from "../utils/case";
import { getSetting } from "./settings";

export interface PricedItem {
  variantId: string; productId: string; productName: string; variantName: string; sku: string;
  imageUrl: string | null; unitPrice: number; compareAtPrice: number | null; quantity: number; stock: number; slug: string;
}

/** Loads authoritative price + stock for the requested variants. Client prices are never read. */
export async function loadPricedItems(db: SupabaseClient, items: { variantId: string; quantity: number }[]): Promise<PricedItem[]> {
  if (!items.length) return [];
  const ids = [...new Set(items.map((i) => i.variantId))];
  const { data, error } = await db
    .from("product_variants")
    .select("id,sku,name,price,compare_at_price,is_active,product:products(id,name,slug,status,product_images(url,sort_order)),inventory(quantity)")
    .in("id", ids);
  if (error) throw error;
  const byId = new Map((data ?? []).map((v: any) => [v.id, v]));
  const merged = new Map<string, number>();
  for (const i of items) merged.set(i.variantId, (merged.get(i.variantId) ?? 0) + i.quantity);

  return [...merged.entries()].map(([variantId, quantity]) => {
    const v: any = byId.get(variantId);
    if (!v || !v.is_active || v.product?.status !== "published") throw badRequest("One or more items are no longer available.", { variantId });
    const images = [...(v.product.product_images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order);
    const inv = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory;
    return {
      variantId, productId: v.product.id, productName: v.product.name, variantName: v.name, sku: v.sku, slug: v.product.slug,
      imageUrl: images[0]?.url ?? null, unitPrice: num(v.price), compareAtPrice: v.compare_at_price == null ? null : num(v.compare_at_price),
      quantity, stock: inv?.quantity ?? 0,
    };
  });
}

export async function loadShipping(db: SupabaseClient) {
  const [{ data: z }, { data: r }] = await Promise.all([
    db.from("shipping_zones").select("*"),
    db.from("shipping_rates").select("*"),
  ]);
  const zones: ShippingZone[] = (z ?? []).map((x: any) => ({
    id: x.id, name: x.name, country: x.country, counties: x.counties ?? [], active: x.active, codAvailable: x.cod_available,
  }));
  const rates: ShippingRate[] = (r ?? []).map((x: any) => ({
    id: x.id, zoneId: x.zone_id, method: x.method, label: x.label, fee: num(x.fee),
    freeThreshold: x.free_threshold == null ? null : num(x.free_threshold), estimatedDays: x.estimated_days, active: x.active,
  }));
  return { zones, rates };
}

export async function loadDiscount(db: SupabaseClient, code: string): Promise<DiscountRule | null> {
  const { data } = await db.from("discounts").select("*").ilike("code", code.trim()).maybeSingle();
  if (!data) return null;
  return {
    code: data.code, type: data.type, value: num(data.value), minSubtotal: num(data.min_subtotal), active: data.is_active,
    startsAt: data.starts_at, expiresAt: data.expires_at, usageLimit: data.usage_limit, timesUsed: data.times_used,
  };
}

export interface Quote extends Totals {
  items: PricedItem[];
  shippingOptions: ShippingOption[];
  selectedShipping: ShippingOption | null;
  discountApplied: string | null;
  discountError: string | null;
  codAvailable: boolean;
  issues: { variantId: string; message: string }[];
}

export interface QuoteInput {
  items: { variantId: string; quantity: number }[];
  country: string; county?: string | null;
  shippingMethod?: ShippingMethod; discountCode?: string;
}

/** The one place a cart is turned into money. Used by /cart/quote and /checkout. */
export async function buildQuote(db: SupabaseClient, input: QuoteInput): Promise<Quote> {
  const items = await loadPricedItems(db, input.items);
  const issues = items.filter((i) => i.quantity > i.stock).map((i) => ({
    variantId: i.variantId,
    message: i.stock === 0 ? `${i.productName} (${i.variantName}) is out of stock.` : `Only ${i.stock} of ${i.productName} (${i.variantName}) left.`,
  }));
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

  const [{ zones, rates }, shippingSettings, tax, payments] = await Promise.all([
    loadShipping(db), getSetting(db, "shipping"), getSetting(db, "tax"), getSetting(db, "payments"),
  ]);
  let shippingOptions = quoteShipping(zones, rates, { country: input.country, county: input.county }, subtotal, shippingSettings.freeThreshold ?? null);
  if (input.country.toUpperCase() !== "KE" && !shippingSettings.internationalEnabled) shippingOptions = [];
  if (!shippingSettings.pickupEnabled) shippingOptions = shippingOptions.filter((o) => o.method !== "pickup");
  const selected = input.shippingMethod ? shippingOptions.find((o) => o.method === input.shippingMethod) ?? null : null;

  let discount: DiscountRule | null = null;
  let discountError: string | null = null;
  if (input.discountCode) {
    discount = await loadDiscount(db, input.discountCode);
    if (!discount) { discountError = "That code is not valid."; }
    else {
      const check = validateDiscount(discount, subtotal);
      if (!check.ok) { discountError = check.reason; discount = null; }
    }
  }

  const totals = computeTotals({
    lines: items, discount, shippingFee: selected?.finalFee ?? 0,
    taxRatePercent: Number(tax.ratePercent ?? 0), taxInclusive: tax.inclusive !== false,
  });
  return {
    ...totals, items, shippingOptions, selectedShipping: selected,
    discountApplied: discount?.code ?? null, discountError,
    codAvailable: Boolean(payments.cod) && !!selected && (selected.method === "pickup" || selected.zone.codAvailable),
    issues,
  };
}

export { normalizeKenyanPhone };
