# Subdomains, admin and POS

One Next.js deployment serves three hostnames. The API stays separate. Host routing is in `apps/web/middleware.ts`.

| Hostname | What it serves | Who |
|---|---|---|
| `kivanacare.com` | storefront | customers |
| `admin.kivanacare.com` | `/admin` back office: products, stock, orders, discounts, content, reports, staff | administrators |
| `pos.kivanacare.com` | `/pos` in-store till | cashiers + administrators |

(Use your real domain.)

## 1. DNS and hosting
1. Point all three names at the same web deployment (A/CNAME records, one TLS certificate per name or a wildcard).
   On Vercel, add the three domains to the same project.
2. Keep the API on its own host (e.g. `api.kivanacare.com`) or behind the web app's `/api` proxy (the default). The web app proxies
   `/api/*` to `API_INTERNAL_URL` on every hostname, so cookies stay first-party **per subdomain**: signing in to the till does not sign
   you in to the admin site, by design.

## 2. Environment
Web app:
```
ADMIN_HOST=admin.kivanacare.com
POS_HOST=pos.kivanacare.com
NEXT_PUBLIC_SITE_URL=https://kivanacare.com
```
API (`apps/api/.env`), **all three origins**, comma-separated. This feeds CORS and the CSRF Origin check:
```
WEB_ORIGIN=https://kivanacare.com,https://admin.kivanacare.com,https://pos.kivanacare.com
COOKIE_SECURE=true
```
With `ADMIN_HOST`/`POS_HOST` empty (local dev) every path works on `localhost:3000` (`/admin`, `/pos`).

What the middleware does once hosts are set:
- `admin.` and `pos.` redirect any storefront path to their own area; `/` shows the area home page.
- The storefront host answers **404** for `/admin` and `/pos`.
- Admin and POS pages send `X-Robots-Tag: noindex`.
- Auth is still enforced by the API on every `/api/admin/*` and `/api/pos/*` call (the page-level checks are only UX).

## 3. Database
Run the new migration `supabase/migrations/20260101000300_pos.sql`. It adds the `cashier` role, `cash` payment method, `orders.channel`
(`online`/`pos`), `served_by`, cash tendered/change, `product_variants.barcode`, and the transactional functions `create_pos_sale` and `void_pos_sale`.

## 4. Staff accounts
1. The person creates an account on the storefront (Register).
2. In **Admin → Staff & POS access**, enter their email and choose *Cashier* (till only) or *Administrator*.
3. They sign in at `pos.` (or `admin.`) with the same email and password.

## 5. How the till works
- Search or **scan a barcode** (a USB scanner types the code and presses Enter; an exact SKU/barcode match goes straight to the basket).
  Set barcodes per variant in **Admin → Products**.
- Prices, discounts, tax and stock are recomputed on the server. The till only displays them.
- **Cash:** staff enters the cash received; the sale completes at once and shows the change to give.
- **M-PESA:** an STK prompt is sent to the customer's phone. The sale only completes when Safaricom confirms payment (same verified
  callback / STK-query path as the website). If the customer doesn't pay, the sale is cancelled and no stock is taken.
- **Card (external terminal):** charge on the card machine, then enter the approval reference. This is a staff confirmation, not an
  online charge, so it is recorded as such. A reference can be used only once.
- Stock is deducted when payment is confirmed. Double-clicks are safe (idempotency key per sale).
- **Void** (administrators only): restocks the items and marks the sale refunded. Cash is returned at the till; M-PESA/card refunds happen outside the system.
- **Receipts** print to an 80 mm thermal printer through the browser print dialog.
- **Today's sales** shows the day's takings split by cash / M-PESA / card (cashiers see only their own; administrators see all tills).
- Admin **Reports → Online vs in-store** compares the two channels.

## 6. Staff security
Applies to every administrator and cashier (customers are unaffected).

| Protection | How it works |
|---|---|
| **Two-step verification (TOTP)** | After the password, staff enter a 6-digit code from an authenticator app (Google/Microsoft Authenticator, Authy). The first sign-in walks them through a QR-code setup. Built on Supabase Auth MFA; the API only accepts admin/POS requests from sessions at assurance level `aal2`, so a stolen password alone is useless. |
| **Auto sign-out** | The browser warns for the last minute then signs out after `STAFF_IDLE_MINUTES` (default 30). The API enforces the same limit server-side, so an abandoned tab is rejected even if the page is tampered with. Activity is sent as a heartbeat. |
| **Till PIN** | Each person creates a 4-6 digit PIN (stored only as a salted scrypt hash; weak PINs like 1234 / 0000 are refused). The till **locks itself after 2 minutes** of no touch (and via the *Lock* button); the basket is kept. Unlocking needs the PIN. 5 wrong tries lock the PIN for 15 minutes **and sign the user out**. |
| **PIN on voids** | Voiding a completed sale needs an administrator's PIN as well as the admin role. |
| **Lost phone / forgotten setup** | An administrator opens **Staff & POS access → Reset security** for that person; they re-enrol at next sign-in. If the *only* admin loses their device, remove the factor in the Supabase dashboard (Authentication → Users → the user → MFA) and sign in again. |

Setup notes: run `supabase/migrations/20260101000400_staff_security.sql`; make sure TOTP MFA is enabled in your Supabase project
(Authentication → Sign In / Providers → Multi-Factor; on by default for hosted projects, `[auth.mfa.totp]` in local `config.toml`).
Environment: `REQUIRE_STAFF_MFA=true` (default) and `STAFF_IDLE_MINUTES=30`. After an account's role is removed or security is reset, an
already-issued access token can live up to its normal expiry (about an hour); the sign-in screens and every guarded API call re-check on each request.

## Limitations
- The till needs an internet connection (no offline mode yet).
- The till lock is a screen lock for the shop floor; the real protection is the verified server session above.
- No cash-drawer open/close float reconciliation yet; the day summary shows takings by method.
- Card payments are recorded, not processed, by the POS.
