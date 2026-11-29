import { NextResponse, type NextRequest } from "next/server";

/**
 * Host-based routing so one deployment can serve three hostnames:
 *   kivanacare.com        → storefront
 *   admin.kivanacare.com  → /admin  (back office)
 *   pos.kivanacare.com    → /pos    (in-store till)
 * Set ADMIN_HOST / POS_HOST (e.g. "admin.kivanacare.com"). With neither set (local dev) every path stays reachable on one host.
 * Once a subdomain is configured, its area is hidden from the storefront host.
 */
const hostOf = (v?: string | null) => (v ?? "").trim().toLowerCase();

export function middleware(req: NextRequest) {
  const admin = hostOf(process.env.ADMIN_HOST);
  const pos = hostOf(process.env.POS_HOST);
  const host = hostOf(req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  const { pathname } = req.nextUrl;
  if (/\.[a-z0-9]+$/i.test(pathname)) return NextResponse.next(); // static files (logo, icons, manifest…)

  const noindex = (res: NextResponse) => { res.headers.set("X-Robots-Tag", "noindex, nofollow"); return res; };
  const isOn = (p: string) => pathname === p || pathname.startsWith(`${p}/`);

  if (admin && host === admin) {
    if (pathname === "/") return noindex(NextResponse.rewrite(new URL("/admin", req.url)));
    if (isOn("/admin") || isOn("/account")) return noindex(NextResponse.next());
    return NextResponse.redirect(new URL("/admin", req.url));
  }
  if (pos && host === pos) {
    if (pathname === "/") return noindex(NextResponse.rewrite(new URL("/pos", req.url)));
    if (isOn("/pos")) return noindex(NextResponse.next());
    return NextResponse.redirect(new URL("/pos", req.url));
  }
  // Storefront (or dev): hide back-office areas once they live on their own subdomains.
  if ((admin && isOn("/admin")) || (pos && isOn("/pos"))) return new NextResponse("Not found", { status: 404 });
  if (isOn("/admin") || isOn("/pos")) return noindex(NextResponse.next());
  return NextResponse.next();
}

export const config = {
  // Skip Next internals and the API proxy; static files are passed through in the handler.
  matcher: ["/((?!_next/|api/).*)"],
  // Vercel multi-service projects do not support the Edge runtime, so run middleware on Node.js (stable in Next 15.5+).
  runtime: "nodejs",
};
