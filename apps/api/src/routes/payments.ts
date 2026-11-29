import type { FastifyInstance } from "fastify";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { normalizeKenyanPhone, parseStkCallback } from "@kivana/shared";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { ok } from "../utils/respond";
import { markEventProcessed, recordEvent, settleCard, settleMpesa } from "../services/payments";

const safeEq = (a: string, b: string) => {
  const A = Buffer.from(a), B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
};

export async function paymentRoutes(app: FastifyInstance) {
  const loadPayment = async (id: string) => {
    const { data } = await app.db.admin.from("payments").select("*,order:orders(id,order_number,user_id,customer_email,customer_name,customer_phone,grand_total,status)").eq("id", id).maybeSingle();
    if (!data) throw notFound("Payment not found.");
    return data as any;
  };

  /** Customer asks us to push an STK prompt for an existing pending M-PESA payment. */
  app.post("/payments/mpesa/stk-push", { config: { rateLimit: { max: 6, timeWindow: "1 minute" } } }, async (req) => {
    const { paymentId, phone } = z.object({ paymentId: z.string().uuid(), phone: z.string().optional() }).parse(req.body);
    const pay = await loadPayment(paymentId);
    if (pay.method !== "mpesa") throw badRequest("This payment is not an M-PESA payment.");
    if (pay.status === "succeeded") return ok({ status: "succeeded" });
    if (["cancelled", "refunded"].includes(pay.order.status)) throw badRequest("This order is no longer payable.");

    const msisdn = normalizeKenyanPhone(phone ?? pay.phone ?? pay.order.customer_phone);
    if (!msisdn) throw badRequest("Enter a valid Safaricom number.");

    const res = await app.mpesa.stkPush({ phone: msisdn, amount: Number(pay.amount), accountRef: pay.order.order_number, description: "KivanaCare" });
    if (!res.ok) {
      await app.db.admin.from("payments").update({ status: "failed", failure_reason: res.message }).eq("id", pay.id);
      throw badRequest(res.message);
    }
    // Initiated only: this does NOT mark anything paid. Only a verified callback / query can do that.
    await app.db.admin.from("payments").update({ status: "initiated", provider_reference: res.checkoutRequestId, phone: msisdn, failure_reason: null }).eq("id", pay.id);
    await app.db.admin.from("orders").update({ payment_status: "initiated" }).eq("id", pay.order_id);
    return ok({ status: "initiated", checkoutRequestId: res.checkoutRequestId });
  });

  /**
   * Daraja callback. Daraja does not sign callbacks, so we (1) require a secret query token only we and
   * Safaricom know, (2) match CheckoutRequestID to a payment we created, (3) de-duplicate by event id,
   * and (4) confirm the outcome directly with Safaricom's STK query before crediting anything.
   */
  app.post("/payments/mpesa/callback", { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req, reply) => {
    const secret = String((req.query as any)?.s ?? "");
    if (!app.env.MPESA_CALLBACK_SECRET || !safeEq(secret, app.env.MPESA_CALLBACK_SECRET)) throw forbidden("Invalid callback token.");
    const parsed = parseStkCallback(req.body);
    const ack = { ResultCode: 0, ResultDesc: "Accepted" };
    if (!parsed) return reply.send(ack);

    const { data: pay } = await app.db.admin.from("payments").select("*").eq("provider", "daraja").eq("provider_reference", parsed.checkoutRequestId).maybeSingle();
    const ev = await recordEvent(app.db.admin, "daraja", parsed.checkoutRequestId, "stk_callback", req.body, pay?.id);
    if (!pay) { req.log.warn({ id: parsed.checkoutRequestId }, "callback for unknown payment"); return reply.send(ack); }
    if (!ev.fresh && ev.processed) return reply.send(ack); // duplicate delivery

    let result = parsed;
    if (parsed.resultCode === 0) {
      const q = await app.mpesa.stkQuery(parsed.checkoutRequestId).catch(() => null);
      if (q?.known && q.resultCode !== 0) result = { ...parsed, resultCode: q.resultCode, resultDesc: q.resultDesc };
      if (!q?.known) req.log.warn("stk query inconclusive; relying on callback + secret token + amount check");
    }
    await settleMpesa(app.db.admin, pay, result);
    await markEventProcessed(app.db.admin, ev.id);
    return reply.send(ack);
  });

  /** Card: create a hosted checkout link for an existing pending card payment. */
  app.post("/payments/card/initialize", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req) => {
    const { paymentId } = z.object({ paymentId: z.string().uuid() }).parse(req.body);
    const pay = await loadPayment(paymentId);
    if (pay.method !== "card") throw badRequest("This payment is not a card payment.");
    if (pay.status === "succeeded") return ok({ status: "succeeded" });
    const txRef = `kv_${pay.id}`;
    const res = await app.card.initialize({
      txRef, amount: Number(pay.amount), currency: "KES",
      email: pay.order.customer_email, name: pay.order.customer_name, phone: pay.order.customer_phone,
    });
    if (!res.ok) throw badRequest(res.message);
    await app.db.admin.from("payments").update({ status: "initiated", provider: "flutterwave", provider_reference: txRef }).eq("id", pay.id);
    return ok({ status: "initiated", redirectUrl: res.link });
  });

  /** Flutterwave webhook: verify header, then re-verify the transaction with Flutterwave before crediting. */
  app.post("/payments/card/webhook", async (req, reply) => {
    const hash = String(req.headers["verif-hash"] ?? "");
    if (!app.env.FLW_SECRET_HASH || !safeEq(hash, app.env.FLW_SECRET_HASH)) throw forbidden("Invalid signature.");
    const body: any = req.body;
    const txRef = body?.data?.tx_ref;
    const eventId = String(body?.data?.id ?? body?.id ?? "");
    if (!txRef || !eventId) return reply.send({ received: true });
    const { data: pay } = await app.db.admin.from("payments").select("*").eq("provider", "flutterwave").eq("provider_reference", txRef).maybeSingle();
    const ev = await recordEvent(app.db.admin, "flutterwave", eventId, String(body?.event ?? "charge"), body, pay?.id);
    if (!pay || (!ev.fresh && ev.processed)) return reply.send({ received: true });
    const v = await app.card.verifyByReference(txRef);
    if (v.found) await settleCard(app.db.admin, pay, v);
    await markEventProcessed(app.db.admin, ev.id);
    return reply.send({ received: true });
  });

  /** Customer returns from the hosted page: verify with the provider rather than trusting the query string. */
  app.post("/payments/card/verify", async (req) => {
    const { paymentId } = z.object({ paymentId: z.string().uuid() }).parse(req.body);
    const pay = await loadPayment(paymentId);
    if (pay.method !== "card" || !pay.provider_reference) throw badRequest("Nothing to verify.");
    const v = await app.card.verifyByReference(pay.provider_reference);
    if (!v.found) return ok({ status: pay.status });
    const r = await settleCard(app.db.admin, pay, v);
    return ok({ status: r.status });
  });

  /** Status poll. For M-PESA, reconciles with Safaricom if the callback hasn't arrived yet. */
  app.get("/payments/:id/status", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    let pay = await loadPayment(id);
    if (pay.method === "mpesa" && pay.status === "initiated" && pay.provider_reference && app.mpesa.configured) {
      const ageMs = Date.now() - new Date(pay.updated_at).getTime();
      if (ageMs > 20_000) {
        const q = await app.mpesa.stkQuery(pay.provider_reference).catch(() => null);
        if (q?.known) {
          // A "success" from the query lacks the receipt; the callback fills it in. Amount is checked against our own record.
          await settleMpesa(app.db.admin, pay, { resultCode: q.resultCode, resultDesc: q.resultDesc, receipt: undefined, amount: undefined });
          pay = await loadPayment(id);
        }
      }
    }
    return ok({ id: pay.id, status: pay.status, failureReason: pay.failure_reason, receiptNumber: pay.receipt_number, orderNumber: pay.order.order_number, orderStatus: pay.order.status });
  });
}
