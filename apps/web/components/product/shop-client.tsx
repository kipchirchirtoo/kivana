"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { api, qs } from "@/lib/api";
import type { Category, Product } from "@/types";
import { Button, EmptyState, Input, Select } from "@/components/ui/primitives";
import { ProductCard, ProductGridSkeleton } from "./product-card";
import { cn } from "@/lib/utils";

const SORTS = [
  { v: "featured", l: "Featured" }, { v: "newest", l: "Newest" }, { v: "popular", l: "Most popular" },
  { v: "price_asc", l: "Price: low to high" }, { v: "price_desc", l: "Price: high to low" },
];
const PAGE_SIZE = 12;

export function ShopClient() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);

  const category = sp.get("category") ?? "";
  const sort = sp.get("sort") ?? "featured";
  const q = sp.get("q") ?? "";
  const minPrice = sp.get("minPrice") ?? "";
  const maxPrice = sp.get("maxPrice") ?? "";
  const inStock = sp.get("inStock") === "true";
  const page = Number(sp.get("page") ?? 1);

  const [search, setSearch] = useState(q);
  const [min, setMin] = useState(minPrice);
  const [max, setMax] = useState(maxPrice);
  useEffect(() => { setSearch(q); setMin(minPrice); setMax(maxPrice); }, [q, minPrice, maxPrice]);

  const update = (patch: Record<string, string | number | boolean | null>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === "" || v === false) next.delete(k); else next.set(k, String(v)); }
    if (!("page" in patch)) next.delete("page");
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: async () => (await api<Category[]>("/categories")).data });
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["products", { category, sort, q, minPrice, maxPrice, inStock, page }],
    placeholderData: keepPreviousData,
    queryFn: () => api<Product[]>(`/products${qs({ category, sort, q, minPrice, maxPrice, inStock: inStock ? "true" : undefined, page, pageSize: PAGE_SIZE })}`),
  });
  const products = data?.data ?? [];
  const meta = data?.meta;
  const hasFilters = !!(category || q || minPrice || maxPrice || inStock);

  const Filters = (
    <div className="space-y-8">
      <form onSubmit={(e) => { e.preventDefault(); update({ q: search.trim() }); }} role="search">
        <label className="eyebrow" htmlFor="shop-search">Search</label>
        <Input id="shop-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" className="mt-2" />
      </form>
      <fieldset>
        <legend className="eyebrow">Category</legend>
        <ul className="mt-3 space-y-1.5 text-sm">
          <li><button className={cn("py-1 hover:text-clay", !category && "font-medium text-cocoa underline underline-offset-4")} onClick={() => update({ category: null })}>All</button></li>
          {categories?.map((c) => (
            <li key={c.id}><button className={cn("py-1 hover:text-clay", category === c.slug && "font-medium text-cocoa underline underline-offset-4")} onClick={() => update({ category: c.slug })}>{c.name}</button></li>
          ))}
        </ul>
      </fieldset>
      <fieldset>
        <legend className="eyebrow">Price (KES)</legend>
        <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); update({ minPrice: min, maxPrice: max }); }}>
          <Input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} placeholder="Min" aria-label="Minimum price" />
          <span aria-hidden>–</span>
          <Input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} placeholder="Max" aria-label="Maximum price" />
          <Button size="sm" variant="soft" type="submit">Go</Button>
        </form>
      </fieldset>
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={inStock} onChange={(e) => update({ inStock: e.target.checked })} className="h-4 w-4 accent-cocoa" /> In stock only
      </label>
      {hasFilters && <Button variant="link" onClick={() => router.push(pathname)}>Clear all filters</Button>}
    </div>
  );

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[240px_1fr]">
      <aside className="hidden lg:block" aria-label="Filters">{Filters}</aside>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}><SlidersHorizontal className="h-4 w-4" />Filters</Button>
          <p className="text-sm text-muted" aria-live="polite">{meta ? `${meta.total} product${meta.total === 1 ? "" : "s"}` : ""}{isFetching && !isLoading ? " · updating…" : ""}</p>
          <div className="flex items-center gap-2"><label htmlFor="sort" className="sr-only">Sort by</label>
            <Select id="sort" value={sort} onChange={(e) => update({ sort: e.target.value })} className="!h-10 w-52">{SORTS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}</Select></div>
        </div>
        {showFilters && <div className="border-b border-line py-6 lg:hidden">{Filters}</div>}

        <div className="mt-8">
          {isLoading ? <ProductGridSkeleton count={8} />
            : isError ? <EmptyState title="We couldn't load products" body="Please check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
            : products.length === 0 ? <EmptyState title="Nothing matches yet" body="Try a different search or clear your filters." action={hasFilters ? <Button variant="outline" onClick={() => router.push(pathname)}>Clear filters</Button> : undefined} />
            : <div className="grid grid-cols-2 gap-x-4 gap-y-10 xl:grid-cols-3">{products.map((p, i) => <ProductCard key={p.id} product={p} priority={i < 3} />)}</div>}
        </div>

        {meta && meta.totalPages > 1 && (
          <nav className="mt-12 flex items-center justify-center gap-2" aria-label="Pagination">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Previous</Button>
            <span className="px-3 text-sm text-muted">Page {meta.page} of {meta.totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => update({ page: page + 1 })}>Next</Button>
          </nav>
        )}
      </div>
    </div>
  );
}
