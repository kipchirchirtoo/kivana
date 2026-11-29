import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  formatKES, ORDER_STATUSES, ORDER_TRANSITIONS, orderUpdateSchema, paginationSchema, PAYMENT_STATUSES, type OrderStatus,
} from "@kivana/shared";
import { badRequest, notFound } from "../../utils/errors";
import { ok, pageMeta, range } from "../../utils/respond";
import { sanitizeSearch } from "../../utils/case";
import { toCsv } from "../../utils/csv";
import { audit } from "../../services/audit";
import { getSetting } from "../../services/settings";

const filterSchema = z.object({
  q: z.string().optional(), status: z.enum(ORDER_STATUSES).optional(), paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  from: z.string().optional(), to: z.string().optional(),
});

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export async function adminOrderRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  const applyFilters = (query: any, f: z.infer<typeof filterSchema>) => {
    if (f.status) query = query.eq("status", f.status);
    if (f.paymentStatus) query = query.eq("payment_status", f.paymentStatus);
    if (f.from) query = query.gte("created_at", f.from);
    if (f.to) query = query.lte("created_at", f.to);
    if (f.q) {
      const s = sanitizeSearch(f.q);
      if (s) query = query.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_email.ilike.%${s}%,customer_phone.ilike.%${s}%`);
    }
    return query;
  };

  app.get("/orders", async (req) => {
    const p = paginationSchema.merge(filterSchema).parse(req.query);
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await applyFilters(db.from("orders").select("*", { count: "exact" }), p).order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok(data, pageMeta(p.page, p.pageSize, count));
  });

  app.get("/orders/export", async (req, reply) => {
    const f = filterSchema.parse(req.query);
    const { data, error } = await applyFilters(db.from("orders").select("*"), f).order("created_at", { ascending: false }).limit(10000);
    if (error) throw error;
    const csv = toCsv(
      ["Order", "Date", "Customer", "Email", "Phone", "Status", "Payment status", "Payment method", "Shipping", "Subtotal", "Discount", "Shipping fee", "Tax", "Total", "Tracking"],
      (data ?? []).map((o: any) => [o.order_number, o.created_at, o.customer_name, o.customer_email, o.customer_phone, o.status, o.payment_status, o.payment_method, o.shipping_method, o.subtotal, o.discount_total, o.shipping_total, o.tax_total, o.grand_total, o.tracking_number]),
    );
    await audit(req, "orders.export", "order", undefined, f);
    return reply.header("Content-Type", "text/csv; charset=utf-8").header("Content-Disposition", 'attachment; filename="kivana-orders.csv"').send(csv);
  });

  const loadOrder = async (id: string) => {
    const { data } = await db.from("orders").select("*,order_items(*),payments(*),order_notes(*)").eq("id", id).maybeSingle();
    if (!data) throw notFound("Order not found.");
    return data as any;
  };

  app.get("/orders/:id", async (req) => ok(await loadOrder(z.object({ id: z.string().uuid() }).parse(req.params).id)));

  app.patch("/orders/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = orderUpdateSchema.parse(req.body);
    const order = await loadOrder(id);
    const patch: Record<string, unknown> = {};
    if (b.trackingNumber !== undefined) patch.tracking_number = b.trackingNumber;
    if (b.carrier !== undefined) patch.carrier = b.carrier;
    if (b.deliveryNotes !== undefined) patch.delivery_notes = b.deliveryNotes;

    if (b.status && b.status !== order.status) {
      const next = b.status as OrderStatus;
      if (!ORDER_TRANSITIONS[order.status as OrderStatus].includes(next)) throw badRequest(`An order that is "${order.status}" can't be moved to "${next}".`);
      if (next === "refunded") throw badRequest("Use the refund action so the payment provider is involved.");

      const payment = [...(order.payments ?? [])].sort((a: any, c: any) => c.created_at.localeCompare(a.created_at))[0];
      if (next === "cancelled") {
        const { error } = await db.rpc("cancel_order", { p_order: id, p_actor: req.user!.id });
        if (error) throw badRequest(error.message);
      } else if (next === "paid") {
        // Manual confirmation (e.g. verified out-of-band). Online payments are confirmed by provider verification, never by this button alone.
        if (order.payment_method !== "cod" && payment?.status !== "succeeded") {
          if (!(req.body as any)?.confirmManualPayment) throw badRequest("This payment has not been verified by the provider. Confirm manual verification to proceed.");
        }
        const { error } = await db.rpc("confirm_payment", { p_payment: payment.id, p_receipt: null, p_paid_amount: null });
        if (error) throw error;
      } else {
        patch.status = next;
        if (next === "shipped") patch.shipped_at = new Date().toISOString();
        if (next === "delivered") {
          patch.delivered_at = new Date().toISOString();
          if (order.payment_method === "cod" && payment && payment.status !== "succeeded") {
            const { error } = await db.rpc("confirm_payment", { p_payment: payment.id, p_receipt: null, p_paid_amount: null });
            if (error) throw error;
          }
        }
        if (["processing", "shipped"].includes(next) && order.payment_method !== "cod" && order.payment_status !== "succeeded") {
          throw badRequest("Payment hasn't been confirmed for this order yet.");
        }
      }
      await db.from("order_notes").insert({ order_id: id, author_id: req.user!.id, body: `Status changed: ${order.status} → ${next}` });
      await audit(req, "order.status", "order", id, { from: order.status, to: next });
    }
    if (Object.keys(patch).length) {
      const { error } = await db.from("orders").update(patch).eq("id", id);
      if (error) throw error;
    }
    if (b.note) await db.from("order_notes").insert({ order_id: id, author_id: req.user!.id, body: b.note });
    return ok(await loadOrder(id));
  });

  /**
   * Refund. Card refunds go through Flutterwave. M-PESA/COD refunds are paid out via Safaricom/cash outside this API
   * (Daraja reversal needs separate Safaricom-approved initiator credentials), so the admin must confirm they have paid it out.
   */
  app.post("/orders/:id/refund", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = z.object({ amount: z.number().positive().optional(), restock: z.boolean().default(false), manualPayoutConfirmed: z.boolean().default(false) }).parse(req.body);
    const order = await loadOrder(id);
    if (!["paid", "processing", "shipped", "delivered"].includes(order.status)) throw badRequest("Only paid orders can be refunded.");
    const payment = (order.payments ?? []).find((p: any) => p.status === "succeeded");
    if (!payment) throw badRequest("No successful payment found for this order.");
    const amount = b.amount ?? Number(payment.amount);
    if (amount > Number(payment.amount)) throw badRequest("Refund is larger than the amount paid.");

    if (payment.method === "card") {
      const r = await app.card.refund(payment.receipt_number, amount);
      if (!r.ok) throw badRequest(`Card provider refused the refund: ${r.message || "unknown error"}`);
    } else if (!b.manualPayoutConfirmed) {
      throw badRequest(payment.method === "mpesa"
        ? "M-PESA refunds are paid out through your Safaricom account. Send the money, then confirm the payout here."
        : "Confirm that the refund has been paid out to the customer.");
    }
    await db.from("payments").update({ status: "refunded", refunded_amount: amount }).eq("id", payment.id);
    await db.from("orders").update({ status: "refunded", payment_status: "refunded" }).eq("id", id);
    if (b.restock) await db.rpc("restore_order_stock", { p_order: id, p_reason: "refund_restock" });
    await db.from("order_notes").insert({ order_id: id, author_id: req.user!.id, body: `Refunded ${formatKES(amount)} via ${payment.method}${b.restock ? " (stock restored)" : ""}` });
    await audit(req, "order.refund", "order", id, { amount, restock: b.restock });
    return ok({ refunded: true });
  });

  app.post("/orders/:id/notes", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { body } = z.object({ body: z.string().min(1).max(1000) }).parse(req.body);
    const { data, error } = await db.from("order_notes").insert({ order_id: id, author_id: req.user!.id, body }).select().single();
    if (error) throw error;
    return ok(data);
  });

  /** Printable invoice (HTML). Open in a new tab and print / save as PDF. */
  app.get("/orders/:id/invoice", async (req, reply) => {
    const o = await loadOrder(z.object({ id: z.string().uuid() }).parse(req.params).id);
    const store = await getSetting(db, "store");
    const a = o.shipping_address;
    const rows = (o.order_items ?? []).map((i: any) =>
      `<tr><td>${esc(i.product_name)}<br><small>${esc(i.variant_name)} · ${esc(i.sku)}</small></td><td class="r">${i.quantity}</td><td class="r">${formatKES(i.unit_price)}</td><td class="r">${formatKES(i.line_total)}</td></tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.order_number)}</title>
<style>body{font:14px/1.5 Georgia,serif;color:#29221f;max-width:760px;margin:40px auto;padding:0 20px}h1{letter-spacing:.2em;font-weight:400;margin:0}
table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:8px 6px;border-bottom:1px solid #e5dccf;text-align:left;vertical-align:top}.r{text-align:right}small{color:#81746b}
.tot td{border:0}.muted{color:#81746b}@media print{button{display:none}}</style></head><body>
<button onclick="print()">Print</button>
<h1>${esc(store.brandName ?? "KIVANA CARE")}</h1><p class="muted">${esc(store.address)}<br>${esc(store.email ?? "")} ${esc(store.phone ?? "")}</p>
<h2>Invoice ${esc(o.order_number)}</h2><p class="muted">${new Date(o.created_at).toLocaleString("en-KE")}</p>
<p><strong>${esc(o.customer_name)}</strong><br>${esc(o.customer_email)}<br>${esc(o.customer_phone)}<br>
${a ? `${esc(a.street ?? "")} ${esc(a.estate ?? "")}<br>${esc(a.town)}, ${esc(a.county ?? "")} ${esc(a.postalCode ?? "")}` : "Store pickup"}</p>
<table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td></td><td class="r">Subtotal</td><td class="r">${formatKES(o.subtotal)}</td></tr>
<tr><td></td><td class="r">Discount${o.discount_code ? ` (${esc(o.discount_code)})` : ""}</td><td class="r">−${formatKES(o.discount_total)}</td></tr>
<tr><td></td><td class="r">Shipping</td><td class="r">${formatKES(o.shipping_total)}</td></tr>
<tr><td></td><td class="r">Tax</td><td class="r">${formatKES(o.tax_total)}</td></tr>
<tr><td></td><td class="r"><strong>Total</strong></td><td class="r"><strong>${formatKES(o.grand_total)}</strong></td></tr></table>
<p class="muted">Payment: ${esc(o.payment_method)} · ${esc(o.payment_status)}</p></body></html>`;
    return reply.header("Content-Type", "text/html; charset=utf-8").send(html);
  });
}
