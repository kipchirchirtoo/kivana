import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { serverApi } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import type { Product } from "@/types";
import { ProductGallery } from "@/components/product/product-gallery";
import { PurchasePanel } from "@/components/product/purchase-panel";
import { ProductReviews } from "@/components/product/product-reviews";
import { ProductCard } from "@/components/product/product-card";
import { SITE_URL } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  const res = await serverApi<Product>(`/products/${encodeURIComponent(slug)}`);
  return res?.data ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return { title: "Product not found" };
  const title = p.seoTitle || p.name;
  const description = p.seoDescription || p.shortDescription || undefined;
  return {
    title, description, alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title, description, type: "website", url: `${SITE_URL}/product/${p.slug}`, images: p.images[0] ? [{ url: p.images[0].url }] : undefined },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, settings] = await Promise.all([load(slug), getSettings()]);
  if (!p) notFound();

  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.shortDescription ?? undefined,
    image: p.images.map((i) => i.url), brand: { "@type": "Brand", name: "Kivana Care" },
    offers: p.variants.map((v) => ({
      "@type": "Offer", priceCurrency: "KES", price: v.price, sku: v.id, url: `${SITE_URL}/product/${p.slug}`,
      availability: v.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    })),
    ...(p.rating?.count ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating.average, reviewCount: p.rating.count } } : {}),
  };

  return (
    <div className="container-page py-8 lg:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-muted">
        <Link href="/shop" className="hover:text-cocoa">Shop</Link>
        {p.category && <> / <Link href={`/shop?category=${p.category.slug}`} className="hover:text-cocoa">{p.category.name}</Link></>} / <span className="text-cocoa">{p.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
        <ProductGallery images={p.images} name={p.name} />
        <PurchasePanel product={p} freeThreshold={settings.shipping.freeThreshold} />
      </div>

      <div className="mt-20 grid gap-12 lg:grid-cols-3">
        {p.description && <section className="lg:col-span-2"><h2 className="text-3xl">About this product</h2><div className="prose-kv mt-5 whitespace-pre-line text-ink/85">{p.description}</div></section>}
        <div className="space-y-10">
          {p.benefits && p.benefits.length > 0 && <section><h2 className="text-2xl">Benefits</h2><ul className="mt-4 space-y-2 text-sm">{p.benefits.map((b) => <li key={b} className="flex gap-3"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-clay" />{b}</li>)}</ul></section>}
          {p.directions && <section><h2 className="text-2xl">Directions for use</h2><p className="mt-4 text-sm leading-relaxed">{p.directions}</p></section>}
          {p.ingredients && p.ingredients.length > 0 && (
            <section><h2 className="text-2xl">Ingredients</h2>
              <ul className="mt-4 space-y-3 text-sm">{p.ingredients.map((i) => <li key={i.id}><span className="font-medium text-cocoa">{i.name}</span>{i.description && <span className="text-muted"> · {i.description}</span>}</li>)}</ul></section>
          )}
        </div>
      </div>

      <ProductReviews productId={p.id} rating={p.rating} />

      {p.related && p.related.length > 0 && (
        <section className="mt-24" aria-labelledby="related"><h2 id="related" className="text-3xl">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">{p.related.map((r) => <ProductCard key={r.id} product={r} />)}</div></section>
      )}
    </div>
  );
}
