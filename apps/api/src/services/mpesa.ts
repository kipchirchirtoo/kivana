import type { Env } from "../env";
import { mpesaConfigured } from "../env";
import { notImplemented } from "../utils/errors";

const BASE = { sandbox: "https://sandbox.safaricom.co.ke", production: "https://api.safaricom.co.ke" } as const;

/** Daraja timestamp in East Africa Time-agnostic form: YYYYMMDDHHmmss. */
export function darajaTimestamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
export const darajaPassword = (shortcode: string, passkey: string, ts: string) =>
  Buffer.from(`${shortcode}${passkey}${ts}`).toString("base64");

export class MpesaClient {
  private token: { value: string; exp: number } | null = null;
  constructor(private env: Env, private fetchImpl: typeof fetch = fetch) {}

  get configured() { return mpesaConfigured(this.env); }
  private assert() {
    if (!this.configured) {
      throw notImplemented("M-PESA is not configured on this server. Set the MPESA_* variables (see docs/PAYMENTS.md).");
    }
  }
  private get base() { return BASE[this.env.MPESA_ENV]; }

  private async accessToken(): Promise<string> {
    this.assert();
    if (this.token && this.token.exp > Date.now() + 30_000) return this.token.value;
    const basic = Buffer.from(`${this.env.MPESA_CONSUMER_KEY}:${this.env.MPESA_CONSUMER_SECRET}`).toString("base64");
    const res = await this.fetchImpl(`${this.base}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${basic}` } });
    if (!res.ok) throw new Error(`Daraja auth failed (${res.status})`);
    const json: any = await res.json();
    this.token = { value: json.access_token, exp: Date.now() + Number(json.expires_in ?? 3599) * 1000 };
    return this.token.value;
  }

  callbackUrl() {
    const u = new URL(this.env.MPESA_CALLBACK_URL!);
    u.searchParams.set("s", this.env.MPESA_CALLBACK_SECRET!);
    return u.toString();
  }

  async stkPush(args: { phone: string; amount: number; accountRef: string; description: string }) {
    const token = await this.accessToken();
    const ts = darajaTimestamp();
    const body = {
      BusinessShortCode: this.env.MPESA_SHORTCODE,
      Password: darajaPassword(this.env.MPESA_SHORTCODE!, this.env.MPESA_PASSKEY!, ts),
      Timestamp: ts,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.ceil(args.amount),
      PartyA: args.phone, PartyB: this.env.MPESA_SHORTCODE, PhoneNumber: args.phone,
      CallBackURL: this.callbackUrl(),
      AccountReference: args.accountRef.slice(0, 12),
      TransactionDesc: args.description.slice(0, 13),
    };
    const res = await this.fetchImpl(`${this.base}/mpesa/stkpush/v1/processrequest`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json.ResponseCode !== "0") {
      return { ok: false as const, message: json.errorMessage ?? json.ResponseDescription ?? "STK push request was rejected." };
    }
    return { ok: true as const, merchantRequestId: String(json.MerchantRequestID), checkoutRequestId: String(json.CheckoutRequestID) };
  }

  /** Server-side verification of an STK transaction directly with Safaricom. */
  async stkQuery(checkoutRequestId: string) {
    const token = await this.accessToken();
    const ts = darajaTimestamp();
    const res = await this.fetchImpl(`${this.base}/mpesa/stkpushquery/v1/query`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        BusinessShortCode: this.env.MPESA_SHORTCODE,
        Password: darajaPassword(this.env.MPESA_SHORTCODE!, this.env.MPESA_PASSKEY!, ts),
        Timestamp: ts, CheckoutRequestID: checkoutRequestId,
      }),
    });
    const json: any = await res.json().catch(() => ({}));
    if (json.ResultCode === undefined) return { known: false as const, raw: json };
    return { known: true as const, resultCode: Number(json.ResultCode), resultDesc: String(json.ResultDesc ?? ""), raw: json };
  }
}
