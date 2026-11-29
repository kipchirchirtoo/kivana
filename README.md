# KIVANA CARE: e-commerce platform

Full-stack store for **Kivana Care**, a Kenyan skincare and body-care brand: storefront, REST API, Supabase database, checkout with M-PESA / card / cash on delivery, and an admin dashboard.

```
apps/web         Next.js 15 (App Router) storefront + /admin  (TypeScript, Tailwind, React Hook Form, Zod, TanStack Query, Zustand)
apps/api         Fastify REST API: all business logic, pricing, payments, roles
packages/shared  Zod schemas, pricing / shipping / M-PESA helpers shared by both apps (unit tested)
supabase/        SQL migrations (schema, RLS, transactional functions)
docs/            Payment integration guide
```

**How the pieces talk.** The browser only ever talks to Next.js. `next.config.ts` proxies `/api/*` to Fastify, so the API can issue `httpOnly`, `SameSite=Lax` session cookies (no tokens in `localStorage`). Fastify talks to Supabase with the **service-role key, which never leaves the API process**. Every `/api/admin/*` route re-checks the caller's role in `user_roles` on the server; the admin UI's role check is cosmetic.

## Requirements

- Node 20+ (tested on 24), pnpm 9+ (`npm i -g pnpm`)
- A Supabase project (free tier is fine)
- For payments: Safaricom Daraja sandbox credentials and/or a Flutterwave account (optional; see `docs/PAYMENTS.md`)

## Setup

```bash
pnpm install
cp .env.example .env        # fill in SUPABASE_* at minimum
```

### 1. Database

Apply the migrations in `supabase/migrations/` **in order**:

```bash
# Option A: Supabase CLI
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push

# Option B: paste each file into the Supabase SQL editor, oldest first
#   20260101000000_schema.sql      tables, enums, triggers
#   20260101000100_rls.sql         Row Level Security + storage bucket policies
#   20260101000200_functions.sql   create_order / confirm_payment / cancel_order / stock functions
```

Generate TypeScript DB types (not committed yet; needs your project): `pnpm gen:types`.

### 2. Seed + first admin

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-strong-password' pnpm seed
```

The seed is idempotent. It creates the four categories, the ten products named in the brief, a range-level ingredient library, sample shipping zones, FAQs about the store, and (if you pass the variables) an admin user.

> **Every price, size, stock level and shipping fee seeded is a clearly-flagged SAMPLE placeholder** (`is_sample_data = true`, SKUs prefixed `SAMPLE-`). Nothing about real pricing, sizes or formulations was invented as fact. Edit each product in `/admin/products` and untick "Sample data" once confirmed. No reviews or testimonials are seeded.

### 3. Run

```bash
pnpm dev          # api on :4000, web on :3000
```

Storefront: http://localhost:3000, admin: http://localhost:3000/admin (sign in with the admin user).

### Commands

| Command | What it does |
|---|---|
| `pnpm dev` / `dev:api` / `dev:web` | Development servers |
| `pnpm typecheck` | `tsc --noEmit` in all packages |
| `pnpm test` | Unit tests (shared logic, API security) + database integration tests |
| `pnpm build` | Production build of the web app (and typecheck of the API) |
| `pnpm seed` | Seed demo data / admin user |
| `pnpm gen:types` | Generate Supabase DB types (requires a linked project) |

## Environment variables

See [`.env.example`](.env.example): it is the reference. Highlights:

| Variable | App | Notes |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | api, web (image host) | |
| `SUPABASE_SERVICE_ROLE_KEY` | **api only** | Never expose to the browser, never prefix with `NEXT_PUBLIC_` |
| `WEB_ORIGIN` | api | Comma-separated allowed origins (CORS + CSRF origin check) |
| `API_INTERNAL_URL` | web | Where Next proxies `/api` to |
| `COOKIE_SECURE` | api | `true` in production (HTTPS) |
| `MPESA_*` | api | Daraja credentials, callback URL + secret |
| `FLW_*`, `CARD_REDIRECT_URL` | api | Flutterwave hosted checkout |

The API validates its environment at boot and refuses to start with a clear message if something required is missing.

## What the API does (all under `/api`)

Responses use one envelope: `{ data, meta? }` or `{ error: { code, message, details? } }`.

- **Auth**: `POST /auth/register|login|logout|refresh|forgot-password|update-password`, `GET /auth/me` (rate limited; cookie sessions)
- **Catalogue**: `GET /products` (search, category, price, availability, sort, pagination), `/products/suggest`, `/products/:slug`, `/categories`, `/categories/:slug/products`
- **Cart / checkout**: `POST /cart/quote` (authoritative prices, shipping, discount), `POST /checkout` (transactional, idempotent), `GET /orders/:id`, `POST /orders/track`; server-side cart for signed-in users at `/cart`, `/cart/items`
- **Payments**: `POST /payments/mpesa/stk-push`, `POST /payments/mpesa/callback`, `POST /payments/card/initialize|webhook|verify`, `GET /payments/:id/status`
- **Customers**: `/customers/me`, `/customers/me/orders`, `/customers/me/addresses` (CRUD), `/wishlist`
- **Reviews**: `GET|POST /products/:id/reviews` (held for moderation; "verified purchase" derived from real paid orders)
- **Content**: `/settings/public`, `/content/home`, `/content/faqs`, `/content/page/:key`, `/newsletter`, `/shipping/zones`
- **Admin** (`/admin/*`, admin role required): dashboard, analytics, reports CSV, products (+ image upload), categories, ingredients, orders (status machine, refunds, notes, invoice, CSV), inventory (+ adjustments, movement history), customers, discounts, shipping zones/rates, settings, content, testimonials, FAQs, review moderation, newsletter, audit log

### Money and payment safety

- Clients send only `variantId` + `quantity`. **Prices, shipping, discount and tax are recomputed server-side** from the database (`apps/api/src/services/pricing.ts`, maths in `packages/shared/src/pricing.ts`).
- `create_order()` (SQL) locks stock rows, re-verifies availability, writes order + items + payment atomically, and is idempotent on `idempotencyKey`.
- Stock is deducted **only when a payment is confirmed** (COD reserves at order time). Cancelling/refunding restores it exactly once.
- An STK push request marks the payment `initiated` only. **Only a verified callback / Safaricom STK query can mark it paid**, and the paid amount must cover the order total.
- Callbacks are de-duplicated through `payment_events (provider, event_id)` and receipt numbers are unique.

## Testing

```bash
pnpm test
```

- `packages/shared`: pricing, discounts, shipping-zone matching, M-PESA phone/callback parsing
- `apps/api/src/app.test.ts`: auth/role guards, CSRF origin check, validation, callback secret, "not configured" behaviour, CSV injection, upload sniffing
- `apps/api/src/db.test.ts`: runs the **real migrations** in an in-process Postgres (PGlite) and verifies order creation, idempotency, payment confirmation, under-payment rejection, duplicate receipts, oversell protection, cancellation stock restore, COD, discount limits, and **RLS** (customers can't see others' orders, call privileged functions, or self-grant admin)

## Admin, POS and subdomains

The back office lives at `/admin` and the in-store till at `/pos`; in production they run on `admin.` and `pos.` subdomains of the same deployment. See [docs/SUBDOMAINS_AND_POS.md](docs/SUBDOMAINS_AND_POS.md) for DNS, environment variables, staff accounts and how the till handles cash / M-PESA / card.

## Deployment

- **Vercel (recommended, one project, two services):** see [docs/VERCEL.md](docs/VERCEL.md) and the root `vercel.json`.
- **Web**: Vercel / any Node host. Set `API_INTERNAL_URL` to the API's URL and `NEXT_PUBLIC_SITE_URL` to the public URL.
- **API**: any Node host (Fly.io, Railway, Render, a VM). `pnpm --filter @kivana/api start`. Set every variable in `.env.example`, `COOKIE_SECURE=true`, `WEB_ORIGIN` to every real origin (storefront + `admin.` + `pos.` subdomains, comma-separated). It must be reachable by Safaricom over public HTTPS for the M-PESA callback.
- Put web and API behind the **same site/domain** (e.g. the web app proxies `/api`) so cookies stay first-party.
- Supabase: run the migrations, create the first admin with `pnpm seed`, and configure Auth → URL settings (Site URL + redirect to `/account/reset-password`) and email templates/SMTP.
- Product images are stored in the public Supabase Storage bucket `product-images` (created by the RLS migration); only admins can write to it.

## Status checklist

**Implemented and verified (typecheck, production build, automated tests)**
- Monorepo, shared package, env validation, migrations for all 31 tables, enums, indexes, RLS, transactional SQL functions
- Fastify API with the route set above, rate limiting, helmet, CORS, cookie auth, CSRF origin check, centralised errors, audit log
- Storefront: homepage (announcement bar, hero, collections, bestsellers, story, ingredients, testimonials, Instagram, newsletter), shop (search/filter/sort/paginate), product page (gallery, variants, stock, reviews, related, JSON-LD), cart, 5-step checkout, account area (profile, addresses, orders + timeline, wishlist, password), order tracking, About/Contact/FAQ/policies, sitemap, robots, skeletons, toasts, mobile nav, search autocomplete
- Admin: dashboard, products (create/edit/archive/upload/variants/SEO), categories (reorder), orders (filters, status machine, payments, refunds, notes, invoice, CSV), inventory (adjust, movements, low stock), customers, discounts, shipping, content (hero, announcement, brand story, contact/social/footer, Instagram, testimonials, FAQs, ingredients, policies), reviews, reports (+CSV), settings

**Needs your credentials / decisions before going live (integration code exists but is untested against the real services)**
- M-PESA Daraja: code written to the Daraja spec; not exercised against Safaricom (no credentials available). See `docs/PAYMENTS.md`.
- Card payments (Flutterwave hosted checkout + webhook verification + refunds): same.
- Supabase: the migrations and SQL functions are tested on PGlite, but the app has **not been run end to end against a live Supabase project** (auth emails, PostgREST embeds, Storage upload). Do a smoke pass after step 1-2 above.
- Email notifications (order confirmation etc.) are not implemented: Supabase Auth sends auth emails only.
- Real product photography, real prices/sizes/ingredients, policy text (Returns, Privacy, Terms ship with neutral holding text), and a logo.

## Known issues / limitations

- No ESLint config yet (`pnpm lint` is a stub); type checking is strict.
- `pnpm gen:types` hasn't been run; the API uses untyped `supabase-js` queries.
- Dashboard/analytics aggregate in the API from the last ≤10-20k orders; fine for a young store, move to SQL views/RPCs as volume grows.
- M-PESA refunds and COD refunds are recorded manually (admin confirms they paid it out); automating Daraja reversals needs Safaricom-approved initiator credentials.
- Guest carts live in the browser (`localStorage`); the server cart endpoints exist for signed-in users but the storefront does not yet sync to them.
- The storefront has no international country list beyond a short default set; international shipping is off by default.
- Product-form validation messages are generic; there is no bulk import.
