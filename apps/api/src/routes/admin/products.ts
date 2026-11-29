import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { categoryInputSchema, ingredientInputSchema, paginationSchema, productInputSchema, type ProductInput } from "@kivana/shared";
import { badRequest, conflict, notFound } from "../../utils/errors";
import { ok, pageMeta, range } from "../../utils/respond";
import { sanitizeSearch } from "../../utils/case";
import { audit } from "../../services/audit";

const ADMIN_PRODUCT_SELECT =
  "*,category:categories(id,name,slug),product_images(id,url,alt,sort_order),product_variants(*,inventory(quantity,low_stock_threshold)),product_ingredients(ingredient_id)";

/** Detect image type from magic bytes (never trust the client-declared mimetype). */
export function sniffImage(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return { mime: "image/webp", ext: "webp" };
  return null;
}

export async function adminProductRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  const writeRelations = async (productId: string, p: ProductInput, actor: string) => {
    await db.from("product_images").delete().eq("product_id", productId);
    if (p.images.length) {
      const { error } = await db.from("product_images").insert(p.images.map((im, i) => ({ product_id: productId, url: im.url, alt: im.alt ?? null, sort_order: i })));
      if (error) throw error;
    }
    await db.from("product_ingredients").delete().eq("product_id", productId);
    if (p.ingredientIds.length) {
      const { error } = await db.from("product_ingredients").insert(p.ingredientIds.map((id) => ({ product_id: productId, ingredient_id: id })));
      if (error) throw error;
    }

    const { data: existing } = await db.from("product_variants").select("id").eq("product_id", productId);
    const keep = new Set(p.variants.filter((v) => v.id).map((v) => v.id!));
    // Variants dropped from the form are deactivated, not deleted, so historic orders keep their link.
    const dropped = (existing ?? []).map((e) => e.id).filter((id) => !keep.has(id));
    if (dropped.length) await db.from("product_variants").update({ is_active: false }).in("id", dropped);

    for (const [i, v] of p.variants.entries()) {
      const row = { product_id: productId, sku: v.sku, barcode: v.barcode?.trim() || null, name: v.name, price: v.price, compare_at_price: v.compareAtPrice ?? null, is_active: v.isActive, sort_order: i };
      let variantId = v.id;
      if (variantId) {
        const { error } = await db.from("product_variants").update(row).eq("id", variantId).eq("product_id", productId);
        if (error) { if (error.code === "23505") throw conflict(`SKU or barcode on "${v.name}" is already in use.`); throw error; }
      } else {
        const { data, error } = await db.from("product_variants").insert(row).select("id").single();
        if (error) { if (error.code === "23505") throw conflict(`SKU "${v.sku}" or its barcode is already in use.`); throw error; }
        variantId = data.id;
      }
      await db.from("inventory").upsert({ variant_id: variantId!, quantity: 0, low_stock_threshold: v.lowStockThreshold }, { onConflict: "variant_id", ignoreDuplicates: true });
      await db.from("inventory").update({ low_stock_threshold: v.lowStockThreshold }).eq("variant_id", variantId!);
      const { data: inv } = await db.from("inventory").select("quantity").eq("variant_id", variantId!).single();
      const delta = v.stock - (inv?.quantity ?? 0);
      if (delta !== 0) {
        const { error } = await db.rpc("apply_stock_movement", {
          p_variant: variantId, p_delta: delta, p_reason: v.id ? "correction" : "initial", p_note: "Set from product form", p_order: null, p_actor: actor,
        });
        if (error) throw error;
      }
    }
  };

  const productRow = (p: ProductInput) => ({
    name: p.name, slug: p.slug, category_id: p.categoryId ?? null, short_description: p.shortDescription ?? null,
    description: p.description ?? null, benefits: p.benefits, directions: p.directions ?? null, badges: p.badges,
    is_featured: p.isFeatured, status: p.status, is_sample_data: p.isSampleData, seo_title: p.seoTitle ?? null, seo_description: p.seoDescription ?? null,
  });

  app.get("/products", async (req) => {
    const q = paginationSchema.extend({ q: z.string().optional(), status: z.enum(["draft", "published", "archived"]).optional() }).parse(req.query);
    let query = db.from("products").select(ADMIN_PRODUCT_SELECT, { count: "exact" });
    if (q.status) query = query.eq("status", q.status);
    if (q.q) { const s = sanitizeSearch(q.q); if (s) query = query.ilike("name", `%${s}%`); }
    const [from, to] = range(q.page, q.pageSize);
    const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok(data, pageMeta(q.page, q.pageSize, count));
  });

  app.get("/products/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { data } = await db.from("products").select(ADMIN_PRODUCT_SELECT).eq("id", id).maybeSingle();
    if (!data) throw notFound("Product not found.");
    return ok(data);
  });

  app.post("/products", async (req) => {
    const p = productInputSchema.parse(req.body);
    const { data, error } = await db.from("products").insert(productRow(p)).select("id").single();
    if (error) { if (error.code === "23505") throw conflict("That URL slug is already used by another product."); throw error; }
    try { await writeRelations(data.id, p, req.user!.id); }
    catch (e) { await db.from("products").delete().eq("id", data.id); throw e; } // no half-created products
    await audit(req, "product.create", "product", data.id, { name: p.name });
    return ok({ id: data.id });
  });

  app.patch("/products/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const p = productInputSchema.parse(req.body);
    const { error } = await db.from("products").update(productRow(p)).eq("id", id);
    if (error) { if (error.code === "23505") throw conflict("That URL slug is already used by another product."); throw error; }
    await writeRelations(id, p, req.user!.id);
    await audit(req, "product.update", "product", id);
    return ok({ id });
  });

  app.delete("/products/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { error } = await db.from("products").update({ status: "archived", is_featured: false }).eq("id", id);
    if (error) throw error;
    await audit(req, "product.archive", "product", id);
    return ok({ archived: true });
  });

  // ----- images -----
  app.post("/uploads", async (req) => {
    const file = await req.file();
    if (!file) throw badRequest("No file uploaded.");
    const buf = await file.toBuffer();
    if (file.file.truncated) throw badRequest("File is larger than 5 MB.");
    const kind = sniffImage(buf);
    if (!kind) throw badRequest("Only JPEG, PNG or WebP images are allowed.");
    const path = `products/${randomUUID()}.${kind.ext}`;
    const { error } = await db.storage.from("product-images").upload(path, buf, { contentType: kind.mime, cacheControl: "31536000" });
    if (error) throw error;
    const { data } = db.storage.from("product-images").getPublicUrl(path);
    await audit(req, "upload.image", "storage", path);
    return ok({ url: data.publicUrl });
  });

  // ----- categories -----
  app.get("/categories", async () => {
    const { data } = await db.from("categories").select("*").order("sort_order");
    return ok(data ?? []);
  });
  app.post("/categories", async (req) => {
    const c = categoryInputSchema.parse(req.body);
    const { data, error } = await db.from("categories").insert({ name: c.name, slug: c.slug, description: c.description ?? null, image_url: c.imageUrl ?? null, sort_order: c.sortOrder, is_active: c.isActive }).select().single();
    if (error) { if (error.code === "23505") throw conflict("That slug is already used."); throw error; }
    await audit(req, "category.create", "category", data.id);
    return ok(data);
  });
  app.patch("/categories/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const c = categoryInputSchema.parse(req.body);
    const { data, error } = await db.from("categories").update({ name: c.name, slug: c.slug, description: c.description ?? null, image_url: c.imageUrl ?? null, sort_order: c.sortOrder, is_active: c.isActive }).eq("id", id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return ok(data);
  });
  app.put("/categories/reorder", async (req) => {
    const { ids } = z.object({ ids: z.array(z.string().uuid()).min(1) }).parse(req.body);
    await Promise.all(ids.map((id, i) => db.from("categories").update({ sort_order: i }).eq("id", id)));
    return ok({ reordered: true });
  });
  app.delete("/categories/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await db.from("categories").delete().eq("id", id); // products keep existing: category_id is set null
    await audit(req, "category.delete", "category", id);
    return ok({ deleted: true });
  });

  // ----- ingredients -----
  app.get("/ingredients", async () => ok((await db.from("ingredients").select("*").order("name")).data ?? []));
  app.post("/ingredients", async (req) => {
    const i = ingredientInputSchema.parse(req.body);
    const { data, error } = await db.from("ingredients").insert({ name: i.name, description: i.description ?? null, image_url: i.imageUrl ?? null, is_confirmed: i.isConfirmed }).select().single();
    if (error) { if (error.code === "23505") throw conflict("That ingredient already exists."); throw error; }
    return ok(data);
  });
  app.patch("/ingredients/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const i = ingredientInputSchema.parse(req.body);
    const { data, error } = await db.from("ingredients").update({ name: i.name, description: i.description ?? null, image_url: i.imageUrl ?? null, is_confirmed: i.isConfirmed }).eq("id", id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return ok(data);
  });
  app.delete("/ingredients/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await db.from("ingredients").delete().eq("id", id);
    return ok({ deleted: true });
  });
}
