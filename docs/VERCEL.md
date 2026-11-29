# Deploying on Vercel (multi-service)

One Vercel project, two services, one domain. Configured in the root [vercel.json](../vercel.json).

| Service | Folder | Public? | What it is |
|---|---|---|---|
| `web` | `apps/web` | yes, everything except `/api/*` | Next.js storefront, `/admin`, `/pos` |
| `api` | `apps/api` | yes, only `/api/*` | Fastify REST API (all routes already live under `/api`) |

**Routing.** `/api/(.*)` goes to `api`, everything else to `web`. Vercel forwards the *original* path, so the API receives
`/api/products` exactly as it does locally. Both services share one origin, so the httpOnly auth cookies stay first-party and
the M-PESA callback is just `https://YOUR-DOMAIN/api/payments/mpesa/callback`.

**Binding.** `web` declares a binding to `api` that injects `API_INTERNAL_URL` (the api service's internal base URL).
Server components use it through `serverApi()` in `apps/web/lib/api.ts`, which joins `api/...` onto it. **Do not set
`API_INTERNAL_URL` yourself in Vercel**; it is injected. Bindings do not resolve during builds or in middleware, so:
- every page that reads store data is rendered per request (root layout has `dynamic = "force-dynamic"`);
- `middleware.ts` (subdomain routing) never calls the API.

On Vercel the Next.js `/api` proxy rewrite is disabled (`process.env.VERCEL`), because the top-level rewrite already routes it.

**API build.** The API is bundled with esbuild into one file (`pnpm bundle` → `apps/api/dist/server.mjs`), which inlines the
`@kivana/shared` workspace package so the function does not depend on workspace TypeScript sources at runtime.
Test locally: `pnpm --filter @kivana/api bundle && node --env-file=.env apps/api/dist/server.mjs`.

## Environment variables (Project → Settings → Environment Variables)
Both services read the project's variables.

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | from Supabase → Settings → API Keys |
| `SUPABASE_ANON_KEY` | the **publishable** key (required in production: the API refuses to start without it) |
| `NODE_ENV` | `production` |
| `COOKIE_SECURE` | `true` |
| `WEB_ORIGIN` | every origin serving the site, comma-separated, e.g. `https://kivanacare.com,https://admin.kivanacare.com,https://pos.kivanacare.com` |
| `NEXT_PUBLIC_SITE_URL` | `https://kivanacare.com` |
| `API_PUBLIC_URL` | `https://kivanacare.com` |
| `ADMIN_HOST`, `POS_HOST` | `admin.kivanacare.com`, `pos.kivanacare.com` (add all three domains to the project) |
| `REQUIRE_STAFF_MFA`, `STAFF_IDLE_MINUTES` | `true`, `30` |
| `MPESA_*`, `FLW_*`, `CARD_REDIRECT_URL` | see [PAYMENTS.md](PAYMENTS.md); `MPESA_CALLBACK_URL` = `https://kivanacare.com/api/payments/mpesa/callback` |
| ~~`API_INTERNAL_URL`~~ | **leave unset** (binding) |

## Local development
Unchanged: `pnpm dev` (api :4000, web :3000; Next proxies `/api`). To run both services the Vercel way: `vercel dev`.

## Things to know on serverless
- **Rate limiting** (`@fastify/rate-limit`) keeps counters in memory, so on serverless each warm instance counts separately.
  Login/OTP-style limits are therefore softer than on a single server. Add a shared store (e.g. Redis/Upstash) before relying on them.
- **Cold starts**: the first request after idle is slower (Supabase calls are over HTTPS, no pooled connections to manage).
- **Idle sign-out and PIN lockout** are stored in Supabase tables, so they work across instances.
- The Supabase **free tier pauses a project after about a week without activity**; restore it from the dashboard before launch, or
  use a paid plan for production.

## Deploying on a *.vercel.app address
A `*.vercel.app` hostname cannot have custom subdomains, so leave `ADMIN_HOST` and `POS_HOST` empty: admin is at `/admin` and the till at `/pos` on the same host.
The ready-made variable list for `https://kivanakenya.vercel.app` is in `.env.production` (git-ignored); paste it into Vercel's environment variables.
