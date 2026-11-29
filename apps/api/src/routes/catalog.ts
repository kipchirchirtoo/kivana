import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { paginationSchema } from "@kivana/shared";
import { notFound } from "../utils/errors";
import { ok, pageMeta, range } from "../utils/respond";
import { num, sanitizeSearch } from "../utils/case";

const LIST_SELECT =
  "id,name,slug,short_description,badges,is_featured,sales_count,created_at,is_sample_data,category:categories(id,name,slug)," +
  "product_images(url,alt,sort_order),product_variants(id,name,price,compare_at_price,is_active,sort_order,inventory(quantity))";

/** Collapse a product row into the card shape the storefront needs. */
export function shapeProduct(p: any) {
  const variants = (p.product_variants ?? []).filter((v: any) => v.is_active)
    .sort((a: any, b: any) => a.sort_order - b.sort_order)
    .map((v: any) => {
      const inv = Array.isArray(v.inventory) ? v.inventory[0] : v.inventory;
      return { id: v.id, name: v.name, price: num(v.price), compare_at_price: v.compare_at_price == null ? null : num(v.compare_at_price), stock: inv?.quantity ?? 0 };
    });
  const images = [...(p.product_images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order);
  const prices = variants.map((v: any) => v.price);
  const { product_variants: _pv, product_images: _pi, ...rest } = p;
  return {
    ...rest, images, variants,
    price_min: prices.length ? Math.min(...prices) : 0, price_max: prices.length ? Math.max(...prices) : 0,
    in_stock: variants.some((v: any) => v.stock > 0),
  };
}

const listQuery = paginationSchema.extend({
  q: z.string().max(80).optional(),
  category: z.string().max(120).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(["featured", "newest", "price_asc", "price_desc", "popular"]).default("featured"),
  inStock: z.enum(["true", "false"]).optional(),
  featured: z.enum(["true", "false"]).optional(),
});

export async function catalogRoutes(app: FastifyInstance) {
  app.get("/products", async (req) => {
    const q = listQuery.parse(req.query);
    let query = app.db.admin.from("products").select(LIST_SELECT, { count: "exact" }).eq("status", "published");
    if (q.q) { const s = sanitizeSearch(q.q); if (s) query = query.or(`name.ilike.%${s}%,short_description.ilike.%${s}%`); }
    if (q.featured === "true") query = query.eq("is_featured", true);
    if (q.category) {
      const { data: cat } = await app.db.admin.from("categories").select("id").eq("slug", q.category).maybeSingle();
      if (!cat) return ok([], pageMeta(q.page, q.pageSize, 0));
      query = query.eq("category_id", cat.id);
    }
    // Price + stock are variant-level, so these are applied after fetch on the (small) published set.
    const needsPost = q.minPrice != null || q.maxPrice != null || q.inStock === "true";
    if (q.sort === "newest") query = query.order("created_at", { ascending: false });
    else if (q.sort === "popular") query = query.order("sales_count", { ascending: false });
    else if (q.sort === "featured") query = query.order("is_featured", { ascending: false }).order("created_at", { ascending: false });
    else query = query.order("created_at", { ascending: false });

    const needsAll = needsPost || q.sort === "price_asc" || q.sort === "price_desc";
    if (!needsAll) {
      const [from, to] = range(q.page, q.pageSize);
      const { data, count, error } = await query.range(from, to);
      if (error) throw error;
      return ok((data ?? []).map(shapeProduct), pageMeta(q.page, q.pageSize, count));
    }
    const { data, error } = await query.limit(1000);
    if (error) throw error;
    let rows = (data ?? []).map(shapeProduct);
    if (q.minPrice != null) rows = rows.filter((r) => r.price_max >= q.minPrice!);
    if (q.maxPrice != null) rows = rows.filter((r) => r.price_min <= q.maxPrice!);
    if (q.inStock === "true") rows = rows.filter((r) => r.in_stock);
    if (q.sort === "price_asc") rows.sort((a, b) => a.price_min - b.price_min);
    if (q.sort === "price_desc") rows.sort((a, b) => b.price_min - a.price_min);
    const [from, to] = range(q.page, q.pageSize);
    return ok(rows.slice(from, to + 1), pageMeta(q.page, q.pageSize, rows.length));
  });

  app.get("/products/suggest", async (req) => {
    const { q } = z.object({ q: z.string().min(1).max(60) }).parse(req.query);
    const s = sanitizeSearch(q);
    if (!s) return ok([]);
    const { data } = await app.db.admin.from("products").select("id,name,slug,product_images(url,sort_order)")
      .eq("status", "published").ilike("name", `%${s}%`).limit(6);
    return ok((data ?? []).map((p: any) => ({ id: p.id, name: p.name, slug: p.slug, image: [...(p.product_images ?? [])].sort((a: any, b: any) => a.sort_order - b.sort_order)[0]?.url ?? null })));
  });

  app.get("/products/:slug", async (req) => {
    const { slug } = z.object({ slug: z.string().max(160) }).parse(req.params);
    const { data, error } = await app.db.admin.from("products")
      .select(`${LIST_SELECT},description,directions,benefits,seo_title,seo_description,product_ingredients(ingredient:ingredients(id,name,description,image_url,is_confirmed))`)
      .eq("slug", slug).eq("status", "published").maybeSingle();
    if (error) throw error;
    if (!data) throw notFound("We couldn't find that product.");
    const shaped: any = shapeProduct(data);
    shaped.ingredients = ((data as any).product_ingredients ?? []).map((pi: any) => pi.ingredient).filter(Boolean);
    delete shaped.product_ingredients;

    const [{ data: reviews }, { data: related }] = await Promise.all([
      app.db.admin.from("reviews").select("rating").eq("product_id", data.id).eq("is_approved", true),
      app.db.admin.from("products").select(LIST_SELECT).eq("status", "published")
        .eq("category_id", (data as any).category?.id ?? "00000000-0000-0000-0000-000000000000").neq("id", data.id).limit(4),
    ]);
    const ratings = (reviews ?? []).map((r) => r.rating as number);
    shaped.rating = { average: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null, count: ratings.length };
    shaped.related = (related ?? []).map(shapeProduct);
    return ok(shaped);
  });

  app.get("/categories", async () => {
    const { data, error } = await app.db.admin.from("categories").select("*").eq("is_active", true).order("sort_order");
    if (error) throw error;
    return ok(data);
  });

  app.get("/categories/:slug/products", async (req) => {
    const { slug } = z.object({ slug: z.string() }).parse(req.params);
    const p = paginationSchema.parse(req.query);
    const { data: cat } = await app.db.admin.from("categories").select("*").eq("slug", slug).eq("is_active", true).maybeSingle();
    if (!cat) throw notFound("Category not found.");
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await app.db.admin.from("products").select(LIST_SELECT, { count: "exact" })
      .eq("status", "published").eq("category_id", cat.id).order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok({ category: cat, products: (data ?? []).map(shapeProduct) }, pageMeta(p.page, p.pageSize, count));
  });
}
