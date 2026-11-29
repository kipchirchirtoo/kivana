import type { MetadataRoute } from "next";
import { serverApi } from "@/lib/api";
import { SITE_URL } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, cats] = await Promise.all([
    serverApi<{ slug: string; createdAt: string }[]>("/products?pageSize=100", 300),
    serverApi<{ slug: string }[]>("/categories", 300),
  ]);
  const statics = ["", "/shop", "/about", "/contact", "/faqs", "/track-order", "/policies/shipping", "/policies/returns", "/privacy-policy", "/terms"];
  return [
    ...statics.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.6 })),
    ...(cats?.data ?? []).map((c) => ({ url: `${SITE_URL}/shop?category=${c.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...(products?.data ?? []).map((p) => ({ url: `${SITE_URL}/product/${p.slug}`, lastModified: p.createdAt, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
