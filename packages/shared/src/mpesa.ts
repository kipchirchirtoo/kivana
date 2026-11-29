/** Normalise Kenyan phone numbers to 2547XXXXXXXX / 2541XXXXXXXX (Daraja format). */
export function normalizeKenyanPhone(input: string): string | null {
  const d = input.replace(/[\s\-()+]/g, "");
  if (/^0[17]\d{8}$/.test(d)) return "254" + d.slice(1);
  if (/^254[17]\d{8}$/.test(d)) return d;
  if (/^[17]\d{8}$/.test(d)) return "254" + d;
  return null;
}

export interface StkCallbackParsed {
  merchantRequestId: string;
  checkoutRequestId: string;
  resultCode: number;
  resultDesc: string;
  amount?: number;
  receipt?: string;
  phone?: string;
  transactionDate?: string;
}

/** Parses Safaricom's STK callback body. Returns null if malformed. */
export function parseStkCallback(body: any): StkCallbackParsed | null {
  const cb = body?.Body?.stkCallback;
  if (!cb || typeof cb.CheckoutRequestID !== "string" || typeof cb.ResultCode !== "number") return null;
  const items: any[] = cb.CallbackMetadata?.Item ?? [];
  const get = (name: string) => items.find((i) => i?.Name === name)?.Value;
  return {
    merchantRequestId: String(cb.MerchantRequestID ?? ""),
    checkoutRequestId: cb.CheckoutRequestID,
    resultCode: cb.ResultCode,
    resultDesc: String(cb.ResultDesc ?? ""),
    amount: get("Amount") != null ? Number(get("Amount")) : undefined,
    receipt: get("MpesaReceiptNumber") != null ? String(get("MpesaReceiptNumber")) : undefined,
    phone: get("PhoneNumber") != null ? String(get("PhoneNumber")) : undefined,
    transactionDate: get("TransactionDate") != null ? String(get("TransactionDate")) : undefined,
  };
}
