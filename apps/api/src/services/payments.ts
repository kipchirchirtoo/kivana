import type { SupabaseClient } from "@supabase/supabase-js";
import type { StkCallbackParsed } from "@kivana/shared";
import { num } from "../utils/case";

/** Insert a provider event keyed by its idempotency id. Returns false if it was already seen. */
export async function recordEvent(
  db: SupabaseClient, provider: string, eventId: string, type: string, payload: unknown, paymentId?: string,
): Promise<{ fresh: boolean; id?: string; processed?: boolean }> {
  const { data, error } = await db.from("payment_events")
    .insert({ provider, event_id: eventId, event_type: type, payload, payment_id: paymentId ?? null }).select("id").single();
  if (!error) return { fresh: true, id: data.id };
  if (error.code === "23505") {
    const { data: existing } = await db.from("payment_events").select("id,processed").eq("provider", provider).eq("event_id", eventId).single();
    return { fresh: false, id: existing?.id, processed: existing?.processed };
  }
  throw error;
}

export const markEventProcessed = (db: SupabaseClient, id?: string) =>
  id ? db.from("payment_events").update({ processed: true }).eq("id", id) : Promise.resolve();

/**
 * Apply a verified M-PESA STK result to a payment. Idempotent: confirm_payment() no-ops on
 * an already-succeeded payment, and failure states never overwrite success.
 */
export async function settleMpesa(db: SupabaseClient, payment: any, r: Pick<StkCallbackParsed, "resultCode" | "resultDesc" | "receipt" | "amount">) {
  if (payment.status === "succeeded") return { status: "succeeded" as const };
  if (r.resultCode === 0) {
    const { error } = await db.rpc("confirm_payment", { p_payment: payment.id, p_receipt: r.receipt ?? null, p_paid_amount: r.amount ?? null });
    if (error) throw error;
    const { data } = await db.from("payments").select("status").eq("id", payment.id).single();
    return { status: (data?.status ?? "failed") as string };
  }
  // 1032 = cancelled by user, 1037 = timeout (no response), others = failure
  const status = r.resultCode === 1032 ? "cancelled" : "failed";
  await db.from("payments").update({ status, failure_reason: r.resultDesc }).eq("id", payment.id).neq("status", "succeeded");
  await db.from("orders").update({ payment_status: status }).eq("id", payment.order_id).neq("payment_status", "succeeded");
  return { status };
}

export async function settleCard(db: SupabaseClient, payment: any, v: { status: string; amount: number; currency: string; transactionId: string }) {
  if (payment.status === "succeeded") return { status: "succeeded" as const };
  const okStatus = v.status === "successful";
  if (okStatus && v.currency === "KES" && v.amount >= num(payment.amount)) {
    const { error } = await db.rpc("confirm_payment", { p_payment: payment.id, p_receipt: v.transactionId, p_paid_amount: v.amount });
    if (error) throw error;
    return { status: "succeeded" as const };
  }
  const status = okStatus ? "failed" : v.status === "pending" ? "initiated" : "failed";
  if (status === "failed") {
    await db.from("payments").update({ status, failure_reason: okStatus ? "Amount or currency mismatch" : `Provider status: ${v.status}` }).eq("id", payment.id);
  }
  return { status };
}
