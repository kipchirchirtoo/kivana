# Payments integration guide

None of the credentials below are committed. All live in the **API** environment (`.env`).
Until configured, the API answers payment calls with `501 NOT_CONFIGURED` and a clear message. It never fakes success.

## M-PESA (Safaricom Daraja, STK Push)

### Sandbox setup
1. Create an app at https://developer.safaricom.co.ke and enable **Lipa na M-PESA Sandbox**.
2. Copy the Consumer Key / Secret, the sandbox Shortcode (`174379`) and Passkey from the "Test credentials" page.
3. Expose the API over public HTTPS (e.g. `ngrok http 4000`).
4. Set in `.env`:
   ```
   MPESA_ENV=sandbox
   MPESA_CONSUMER_KEY=…
   MPESA_CONSUMER_SECRET=…
   MPESA_SHORTCODE=174379
   MPESA_PASSKEY=…
   MPESA_CALLBACK_URL=https://<tunnel>/api/payments/mpesa/callback
   MPESA_CALLBACK_SECRET=<random string, at least 16 chars>
   ```
5. In `/admin/settings` make sure **M-PESA** is enabled. Use a Safaricom sandbox test number at checkout.

### Flow
```
checkout  POST /api/checkout            -> order (awaiting_payment) + payment (pending)
          POST /api/payments/mpesa/stk-push {paymentId, phone}
                                        -> Daraja STK push; payment = initiated (NOT paid)
customer  enters PIN on phone
Safaricom POST /api/payments/mpesa/callback?s=<MPESA_CALLBACK_SECRET>
                                        -> verified (below) -> confirm_payment() -> order paid, stock deducted
browser   polls GET /api/payments/:id/status (also reconciles via STK Query if a callback is late)
```

### Callback verification (Daraja doesn't sign callbacks)
1. The URL carries a secret query token that is compared in constant time.
2. `CheckoutRequestID` must match a payment we created.
3. Event is recorded in `payment_events (provider, event_id)`; duplicate deliveries are acknowledged and ignored (idempotency).
4. For a success result the API calls **STK Push Query** to confirm the outcome with Safaricom before crediting.
5. `confirm_payment()` rejects an amount below the order total and the M-PESA receipt number is unique.

Result code `0` = paid, `1032` = cancelled by the user, anything else = failed. These show as distinct states in the UI with a retry option.

### Going live
Apply for a production Paybill/Till, switch `MPESA_ENV=production`, and use production credentials + callback URL.

## Card payments (Flutterwave hosted checkout)

Card details never touch our servers: the customer is redirected to Flutterwave's hosted page.

1. Create a Flutterwave account; copy the **Secret key**.
2. In Dashboard → Settings → Webhooks set the URL to `https://<api>/api/payments/card/webhook` and choose a **Secret hash**.
3. `.env`:
   ```
   FLW_SECRET_KEY=…
   FLW_SECRET_HASH=<the secret hash from step 2>
   CARD_REDIRECT_URL=https://<site>/checkout/card-return
   ```
4. Enable **Card** in `/admin/settings`.

`POST /payments/card/initialize` creates the hosted link (`tx_ref = kv_<paymentId>`). The webhook checks the `verif-hash` header, then **re-verifies the transaction with Flutterwave by reference** (amount, currency, status) before `confirm_payment()`. The return page (`/checkout/card-return`) ignores the query-string status and verifies via the API too. Admin refunds for card orders call Flutterwave's refund endpoint.

## Cash on delivery
Enable in `/admin/settings` and tick **Cash on delivery available here** on each shipping zone where it's allowed. Stock is reserved when the order is placed; the payment is marked paid when the admin marks the order delivered.

## Refunds
- **Card**: via the provider API from the order page.
- **M-PESA / COD**: Daraja reversals require Safaricom-approved initiator credentials, so the admin pays the customer out (M-PESA/cash) and then confirms the payout in the refund dialog; the order is only marked refunded after that confirmation.
