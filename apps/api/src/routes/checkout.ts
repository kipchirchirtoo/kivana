import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { checkoutSchema, normalizeKenyanPhone, quoteSchema } from "@kivana/shared";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { ok } from "../utils/respond";
import { buildQuote } from "../services/pricing";
import { getSetting } from "../services/settings";

export async function checkoutRoutes(app: FastifyInstance) {
  /** Authoritative price/shipping/discount quote for the cart. The web only displays this. */
  app.post("/cart/quote", async (req) => {
    const body = quoteSchema.parse(req.body);
    const q = await buildQuote(app.db.admin, body);
    return ok(q);
  });

  app.post("/checkout", { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (req) => {
    const body = checkoutSchema.parse(req.body);
    const isPickup = body.shippingMethod === "pickup";
    if (!isPickup && !body.address) throw badRequest("A delivery address is required.");

    const payments = await getSetting(app.db.admin, "payments");
    if (!payments[body.paymentMethod]) throw badRequest("That payment method is not available.");

    const quote = await buildQuote(app.db.admin, {
      items: body.items, country: body.address?.country ?? body.customer.country, county: body.address?.county,
      shippingMethod: body.shippingMethod, discountCode: body.discountCode,
    });
    if (!quote.selectedShipping) throw badRequest("That delivery option is not available for your location.");
    if (quote.issues.length) throw badRequest(quote.issues[0].message, quote.issues);
    if (body.discountCode && quote.discountError) throw badRequest(quote.discountError);
    if (body.paymentMethod === "cod" && !quote.codAvailable) throw badRequest("Cash on delivery is not available for this delivery area.");

    let mpesaPhone: string | undefined;
    if (body.paymentMethod === "mpesa") {
      const n = normalizeKenyanPhone(body.mpesaPhone ?? body.customer.phone);
      if (!n) throw badRequest("Enter a valid Safaricom number, e.g. 0712 345 678.");
      mpesaPhone = n;
    }

    const payload = {
      user_id: req.user?.id ?? "",
      idempotency_key: body.idempotencyKey,
      payment_method: body.paymentMethod,
      shipping_method: body.shippingMethod,
      subtotal: quote.subtotal, discount_total: quote.discountTotal, shipping_total: quote.shippingTotal,
      tax_total: quote.taxTotal, grand_total: quote.grandTotal, discount_code: quote.discountApplied,
      customer_name: body.customer.fullName, customer_email: body.customer.email.toLowerCase(), customer_phone: body.customer.phone,
      shipping_address: isPickup ? null : body.address,
      mpesa_phone: mpesaPhone ?? null,
      items: quote.items.map((i) => ({
        variant_id: i.variantId, product_id: i.productId, product_name: i.productName, variant_name: i.variantName,
        sku: i.sku, image_url: i.imageUrl, unit_price: i.unitPrice, quantity: i.quantity,
      })),
    };
    const { data, error } = await app.db.admin.rpc("create_order", { p: payload });
    if (error) throw error;
    return ok({
      orderId: data.order.id, orderNumber: data.order.order_number, paymentId: data.payment.id,
      paymentMethod: body.paymentMethod, grandTotal: data.order.grand_total, status: data.order.status, replayed: data.replayed,
    });
  });

  const ORDER_SELECT = "*,order_items(*),payments(id,method,status,amount,receipt_number,failure_reason,created_at)";

  app.get("/orders/:id", { preHandler: app.requireUser }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { data } = await app.db.admin.from("orders").select(ORDER_SELECT).eq("id", id).maybeSingle();
    if (!data) throw notFound("Order not found.");
    if (data.user_id !== req.user!.id && !req.user!.isAdmin) throw forbidden();
    return ok(data);
  });

  /** Guest-friendly tracking: requires BOTH order number and the email used. */
  app.post("/orders/track", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const { orderNumber, email } = z.object({ orderNumber: z.string().min(3).max(30), email: z.string().email() }).parse(req.body);
    const { data } = await app.db.admin.from("orders")
      .select("order_number,status,payment_status,shipping_method,tracking_number,carrier,created_at,paid_at,shipped_at,delivered_at,grand_total,customer_email,order_items(product_name,variant_name,quantity)")
      .ilike("order_number", orderNumber.trim()).maybeSingle();
    if (!data || data.customer_email.toLowerCase() !== email.toLowerCase()) throw notFound("We couldn't find an order matching those details.");
    const { customer_email: _e, ...safe } = data;
    return ok(safe);
  });
}
