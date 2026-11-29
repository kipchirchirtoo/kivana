import type { NextConfig } from "next";

const API = process.env.API_INTERNAL_URL ?? "http://localhost:4000";
const supabaseHost = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname : undefined;

const config: NextConfig = {
  transpilePackages: ["@kivana/shared"],
  poweredByHeader: false,
  images: {
    // Vercel's /_next/image optimizer is not reachable through multi-service routing (404), so serve the
    // (already resized) originals directly there. Local dev and other hosts keep optimization.
    unoptimized: !!process.env.VERCEL,
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost }] : [],
  },
  // Same-origin proxy: the browser only talks to Next, which forwards /api to Fastify.
  // This lets the API use httpOnly SameSite cookies without cross-site CORS.
  async redirects() {
    return [
      { source: "/policies/privacy", destination: "/privacy-policy", permanent: true },
      { source: "/policies/terms", destination: "/terms", permanent: true },
    ];
  },
  async rewrites() {
    // On Vercel the top-level vercel.json rewrite sends /api/* straight to the api service, so Next must not
    // proxy it (and bindings are not available while building). Everywhere else Next proxies to Fastify.
    if (process.env.VERCEL) return [];
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};
export default config;
