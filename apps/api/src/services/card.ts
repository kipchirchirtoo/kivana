import type { Env } from "../env";
import { cardConfigured } from "../env";
import { notImplemented } from "../utils/errors";

/**
 * Flutterwave hosted checkout (Standard). Card data never touches this server: the customer is
 * redirected to Flutterwave's hosted page and we only receive a verified transaction result.
 */
export class CardClient {
  constructor(private env: Env, private fetchImpl: typeof fetch = fetch) {}
  get configured() { return cardConfigured(this.env); }
  private assert() {
    if (!this.configured) throw notImplemented("Card payments are not configured. Set FLW_SECRET_KEY, FLW_SECRET_HASH and CARD_REDIRECT_URL (see docs/PAYMENTS.md).");
  }
  private headers() { return { Authorization: `Bearer ${this.env.FLW_SECRET_KEY}`, "Content-Type": "application/json" }; }

  async initialize(args: { txRef: string; amount: number; currency: string; email: string; name: string; phone: string }) {
    this.assert();
    const res = await this.fetchImpl("https://api.flutterwave.com/v3/payments", {
      method: "POST", headers: this.headers(),
      body: JSON.stringify({
        tx_ref: args.txRef, amount: args.amount, currency: args.currency, redirect_url: this.env.CARD_REDIRECT_URL,
        customer: { email: args.email, name: args.name, phonenumber: args.phone },
        customizations: { title: "KIVANA CARE" },
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json.status !== "success" || !json.data?.link) return { ok: false as const, message: json.message ?? "Could not start card payment." };
    return { ok: true as const, link: String(json.data.link) };
  }

  /** Authoritative verification by our own reference; never trust the webhook body alone. */
  async verifyByReference(txRef: string) {
    this.assert();
    const res = await this.fetchImpl(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`, { headers: this.headers() });
    const json: any = await res.json().catch(() => ({}));
    const d = json?.data;
    if (!d) return { found: false as const };
    return { found: true as const, status: String(d.status), amount: Number(d.amount), currency: String(d.currency), transactionId: String(d.id), flwRef: String(d.flw_ref ?? "") };
  }

  async refund(transactionId: string, amount: number) {
    this.assert();
    const res = await this.fetchImpl(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/refund`, {
      method: "POST", headers: this.headers(), body: JSON.stringify({ amount }),
    });
    const json: any = await res.json().catch(() => ({}));
    return { ok: res.ok && json.status === "success", message: String(json.message ?? "") };
  }
}
