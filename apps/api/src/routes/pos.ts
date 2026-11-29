import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { normalizeKenyanPhone } from "@kivana/shared";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { ok } from "../utils/respond";
import { num } from "../utils/case";
import { buildQuote } from "../services/pricing";
import { audit } from "../services/audit";
import { verifyPin } from "../services/pin";
import { AppError } from "../utils/errors";

const saleSchema = z.object({
  idempotencyKey: z.string().min(8).max(100),
  items: z.array(z.object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(999) })).min(1).max(100),
  discountCode: z.string().max(40).optional(),
  paymentMethod: z.enum(["cash", "mpesa", "card"]),
  cashTendered: z.number().min(0).max(10_000_000).optional(),
  mpesaPhone: z.string().max(20).optional(),
  cardReference: z.string().max(60).optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(20).optional(),
});

/** Start of the current day in Nairobi (UTC+3, no DST) as an ISO string. */
const nairobiDayStart = (dateStr?: string) => {
  const d = dateStr ? new Date(`${dateStr}T00:00:00+03:00`) : (() => {
    const n = new Date(Date.now() + 3 * 3600_000);
    return new Date(`${n.toISOString().slice(0, 10)}T00:00:00+03:00`);
  })();
  return d;
};

const SALE_SELECT = "id,order_number,status,payment_method,payment_status,subtotal,discount_total,tax_total,grand_total,discount_code,customer_name,customer_phone,cash_tendered,cash_change,created_at,paid_at,served_by,order_items(product_name,variant_name,sku,unit_price,quantity,line_total),payments(id,method,status,amount,receipt_number,failure_reason)";

/** In-store POS. Staff (cashier or admin) only. Prices, stock and totals are always recomputed server-side. */
export async function posRoutes(app: FastifyInstance) {
  await app.register(async (pos) => {
    pos.addHook("preHandler", pos.requireStaff);
    const db = app.db.admin;

    /** Whole sellable catalogue in one payload: a shop catalogue is small and this keeps the till instant. */
    pos.get("/catalog", async () => {
      const { data, error } = await db.from("product_variants")
        .select("id,sku,barcode,name,price,is_active,product:products(id,name,status,category:categories(name,slug),product_images(url,sort_order)),inventory(quantity,low_stock_threshold)")
        .eq("is_active", true);
      if (error) throw error;
      const rows = (data ?? []).filter((v: any) => v.product?.status === "published").map((v: any) => {
        const imgs = [...(v.product.product_images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order);
        const inv = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory;
        return {
          variantId: v.id, productId: v.product.id, productName: v.product.name, variantName: v.name, sku: v.sku, barcode: v.barcode ?? null,
          price: num(v.price), stock: inv?.quantity ?? 0, lowStockThreshold: inv?.low_stock_threshold ?? 5,
          imageUrl: imgs[0]?.url ?? null, category: v.product.category?.name ?? null, categorySlug: v.product.category?.slug ?? null,
        };
      });
      rows.sort((a, b) => a.productName.localeCompare(b.productName));
      return ok(rows);
    });

    /** Totals preview (pickup, no shipping) so the till shows exactly what will be charged. */
    pos.post("/quote", async (req) => {
      const body = z.object({ items: saleSchema.shape.items, discountCode: z.string().max(40).optional() }).parse(req.body);
      const q = await buildQuote(db, { items: body.items, country: "KE", shippingMethod: "pickup", discountCode: body.discountCode });
      return ok({
        subtotal: q.subtotal, discountTotal: q.discountTotal, taxTotal: q.taxTotal, grandTotal: q.grandTotal,
        discountApplied: q.discountApplied, discountError: q.discountError, issues: q.issues,
        lines: q.items.map((i) => ({ variantId: i.variantId, unitPrice: i.unitPrice, quantity: i.quantity, stock: i.stock })),
      });
    });

    pos.post("/sales", { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req) => {
      const body = saleSchema.parse(req.body);
      const q = await buildQuote(db, { items: body.items, country: "KE", shippingMethod: "pickup", discountCode: body.discountCode });
      if (q.issues.length) throw badRequest(q.issues[0].message, q.issues);
      if (body.discountCode && q.discountError) throw badRequest(q.discountError);

      let mpesaPhone: string | undefined;
      if (body.paymentMethod === "mpesa") {
        const n = normalizeKenyanPhone(body.mpesaPhone ?? body.customerPhone ?? "");
        if (!n) throw badRequest("Enter a valid Safaricom number, e.g. 0712 345 678.");
        mpesaPhone = n;
      }
      if (body.paymentMethod === "cash" && (body.cashTendered ?? 0) < q.grandTotal) throw badRequest("Cash received is less than the total.");

      const payload = {
        idempotency_key: `pos-${body.idempotencyKey}`, payment_method: body.paymentMethod, served_by: req.user!.id,
        subtotal: q.subtotal, discount_total: q.discountTotal, tax_total: q.taxTotal, grand_total: q.grandTotal, discount_code: q.discountApplied,
        customer_name: body.customerName ?? "", customer_phone: mpesaPhone ?? body.customerPhone ?? "",
        mpesa_phone: mpesaPhone ?? null, cash_tendered: body.cashTendered ?? null, card_reference: body.cardReference ?? null,
        items: q.items.map((i) => ({
          variant_id: i.variantId, product_id: i.productId, product_name: i.productName, variant_name: i.variantName,
          sku: i.sku, image_url: i.imageUrl, unit_price: i.unitPrice, quantity: i.quantity,
        })),
      };
      const { data, error } = await db.rpc("create_pos_sale", { p: payload });
      if (error) {
        if (error.code === "P0002") throw badRequest("An item just went out of stock. Refresh and try again.");
        if (error.code === "P0005") throw badRequest("Cash received is less than the total.");
        if (error.code === "P0003") throw badRequest("That discount code has reached its usage limit.");
        if (error.code === "23505" && /receipt/i.test(error.message)) throw badRequest("That payment reference has already been used on another sale.");
        throw error;
      }
      return ok({
        orderId: data.order.id, orderNumber: data.order.order_number, paymentId: data.payment.id, status: data.order.status,
        paymentStatus: data.payment.status, grandTotal: num(data.order.grand_total), cashChange: data.order.cash_change == null ? null : num(data.order.cash_change),
        replayed: data.replayed,
      });
    });

    /** Today's (or a given day's) sales + totals by payment method. Cashiers see only their own; admins see all. */
    pos.get("/sales", async (req) => {
      const { date } = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(req.query);
      const from = nairobiDayStart(date);
      const to = new Date(from.getTime() + 86400_000);
      let query = db.from("orders").select(SALE_SELECT).eq("channel", "pos")
        .gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).order("created_at", { ascending: false }).limit(500);
      if (!req.user!.isAdmin) query = query.eq("served_by", req.user!.id);
      const { data, error } = await query;
      if (error) throw error;
      const sales = data ?? [];
      const done = sales.filter((s: any) => s.payment_status === "succeeded" && ["paid", "delivered"].includes(s.status));
      const byMethod: Record<string, { count: number; total: number }> = {};
      for (const s of done as any[]) { const e = (byMethod[s.payment_method] ??= { count: 0, total: 0 }); e.count++; e.total += num(s.grand_total); }
      return ok({
        date: from.toISOString().slice(0, 10), sales,
        totals: { count: done.length, revenue: done.reduce((a: number, s: any) => a + num(s.grand_total), 0), byMethod },
      });
    });

    pos.get("/sales/:id", async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { data } = await db.from("orders").select(SALE_SELECT).eq("id", id).eq("channel", "pos").maybeSingle();
      if (!data) throw notFound("Sale not found.");
      if (!req.user!.isAdmin && data.served_by !== req.user!.id) throw forbidden();
      return ok(data);
    });

    /** Abandon an M-PESA sale that was never paid (customer declined / timed out). No stock was taken. */
    pos.post("/sales/:id/cancel", async (req) => {
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { data: o } = await db.from("orders").select("id,status,channel,served_by").eq("id", id).maybeSingle();
      if (!o || o.channel !== "pos") throw notFound("Sale not found.");
      if (!req.user!.isAdmin && o.served_by !== req.user!.id) throw forbidden();
      if (o.status !== "awaiting_payment") throw badRequest("Only unpaid sales can be cancelled. Completed sales must be voided by an administrator.");
      const { error } = await db.rpc("cancel_order", { p_order: id, p_actor: req.user!.id });
      if (error) throw error;
      return ok({ cancelled: true });
    });

    /** Void a completed sale (restocks, marks refunded). Administrators only. */
    pos.post("/sales/:id/void", async (req) => {
      if (!req.user!.isAdmin) throw forbidden("Only an administrator can void a completed sale.");
      const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
      const { reason, pin } = z.object({ reason: z.string().min(3).max(300), pin: z.string().max(6) }).parse(req.body);
      const check = await verifyPin(db, req.user!.id, pin);
      if (!check.ok) throw new AppError(check.locked ? 423 : 401, check.locked ? "PIN_LOCKED" : "PIN_INVALID", check.locked ? "PIN locked. Sign in again." : `Wrong PIN. ${check.attemptsLeft} attempts left.`);
      const { error } = await db.rpc("void_pos_sale", { p_order: id, p_actor: req.user!.id, p_reason: reason });
      if (error) throw badRequest(error.message);
      await audit(req, "pos.void", "order", id, { reason });
      return ok({ voided: true });
    });
  }, { prefix: "/pos" });
}
