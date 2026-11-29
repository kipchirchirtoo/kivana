import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { addressSchema, cartItemSchema, paginationSchema, profileUpdateSchema } from "@kivana/shared";
import { notFound } from "../utils/errors";
import { ok, pageMeta, range } from "../utils/respond";
import { shapeProduct } from "./catalog";

const addrRow = (userId: string, a: z.infer<typeof addressSchema>) => ({
  user_id: userId, label: a.label ?? null, full_name: a.fullName, phone: a.phone, country: a.country,
  county: a.county ?? null, town: a.town, estate: a.estate ?? null, street: a.street ?? null,
  postal_code: a.postalCode ?? null, instructions: a.instructions ?? null, is_default: a.isDefault ?? false,
});

export async function customerRoutes(app: FastifyInstance) {
  const guard = { preHandler: app.requireUser };

  app.get("/customers/me", guard, async (req) => {
    const { data } = await app.db.admin.from("profiles").select("id,email,full_name,phone,created_at").eq("id", req.user!.id).single();
    return ok(data);
  });
  app.patch("/customers/me", guard, async (req) => {
    const b = profileUpdateSchema.parse(req.body);
    const patch: Record<string, unknown> = {};
    if (b.fullName !== undefined) patch.full_name = b.fullName;
    if (b.phone !== undefined) patch.phone = b.phone;
    const { data, error } = await app.db.admin.from("profiles").update(patch).eq("id", req.user!.id).select("id,email,full_name,phone").single();
    if (error) throw error;
    return ok(data);
  });

  app.get("/customers/me/orders", guard, async (req) => {
    const p = paginationSchema.parse(req.query);
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await app.db.admin.from("orders")
      .select("id,order_number,status,payment_status,payment_method,grand_total,created_at,order_items(product_name,variant_name,quantity,image_url)", { count: "exact" })
      .eq("user_id", req.user!.id).order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok(data, pageMeta(p.page, p.pageSize, count));
  });

  // ----- addresses -----
  app.get("/customers/me/addresses", guard, async (req) => {
    const { data } = await app.db.admin.from("addresses").select("*").eq("user_id", req.user!.id).order("is_default", { ascending: false }).order("created_at");
    return ok(data ?? []);
  });
  app.post("/customers/me/addresses", guard, async (req) => {
    const a = addressSchema.parse(req.body);
    if (a.isDefault) await app.db.admin.from("addresses").update({ is_default: false }).eq("user_id", req.user!.id);
    const { data, error } = await app.db.admin.from("addresses").insert(addrRow(req.user!.id, a)).select().single();
    if (error) throw error;
    return ok(data);
  });
  app.patch("/customers/me/addresses/:id", guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const a = addressSchema.parse(req.body);
    if (a.isDefault) await app.db.admin.from("addresses").update({ is_default: false }).eq("user_id", req.user!.id);
    const { user_id: _u, ...row } = addrRow(req.user!.id, a);
    const { data, error } = await app.db.admin.from("addresses").update(row).eq("id", id).eq("user_id", req.user!.id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound("Address not found.");
    return ok(data);
  });
  app.delete("/customers/me/addresses/:id", guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    await app.db.admin.from("addresses").delete().eq("id", id).eq("user_id", req.user!.id);
    return ok({ deleted: true });
  });

  // ----- wishlist -----
  const wishlistId = async (userId: string) => {
    const { data } = await app.db.admin.from("wishlists").upsert({ user_id: userId }, { onConflict: "user_id" }).select("id").single();
    return data!.id as string;
  };
  app.get("/wishlist", guard, async (req) => {
    const id = await wishlistId(req.user!.id);
    const { data } = await app.db.admin.from("wishlist_items")
      .select("product:products(id,name,slug,short_description,badges,is_featured,product_images(url,alt,sort_order),product_variants(id,name,price,compare_at_price,is_active,sort_order,inventory(quantity)))")
      .eq("wishlist_id", id).order("created_at", { ascending: false });
    return ok((data ?? []).map((r: any) => shapeProduct(r.product)).filter(Boolean));
  });
  app.get("/wishlist/ids", guard, async (req) => {
    const id = await wishlistId(req.user!.id);
    const { data } = await app.db.admin.from("wishlist_items").select("product_id").eq("wishlist_id", id);
    return ok((data ?? []).map((r) => r.product_id));
  });
  app.put("/wishlist/:productId", guard, async (req) => {
    const { productId } = z.object({ productId: z.string().uuid() }).parse(req.params);
    const id = await wishlistId(req.user!.id);
    await app.db.admin.from("wishlist_items").upsert({ wishlist_id: id, product_id: productId });
    return ok({ added: true });
  });
  app.delete("/wishlist/:productId", guard, async (req) => {
    const { productId } = z.object({ productId: z.string().uuid() }).parse(req.params);
    const id = await wishlistId(req.user!.id);
    await app.db.admin.from("wishlist_items").delete().eq("wishlist_id", id).eq("product_id", productId);
    return ok({ removed: true });
  });

  // ----- server-side cart for signed-in customers (guest carts live in the browser) -----
  const cartId = async (userId: string) => {
    const { data: existing } = await app.db.admin.from("carts").select("id").eq("user_id", userId).maybeSingle();
    if (existing) return existing.id as string;
    const { data } = await app.db.admin.from("carts").insert({ user_id: userId }).select("id").single();
    return data!.id as string;
  };
  app.get("/cart", guard, async (req) => {
    const id = await cartId(req.user!.id);
    const { data } = await app.db.admin.from("cart_items").select("id,variant_id,quantity").eq("cart_id", id);
    return ok({ id, items: data ?? [] });
  });
  app.post("/cart/items", guard, async (req) => {
    const b = cartItemSchema.parse(req.body);
    const id = await cartId(req.user!.id);
    const { data: cur } = await app.db.admin.from("cart_items").select("id,quantity").eq("cart_id", id).eq("variant_id", b.variantId).maybeSingle();
    const quantity = Math.min((cur?.quantity ?? 0) + b.quantity, 50);
    const { data, error } = await app.db.admin.from("cart_items").upsert({ cart_id: id, variant_id: b.variantId, quantity }, { onConflict: "cart_id,variant_id" }).select().single();
    if (error) throw error;
    return ok(data);
  });
  app.patch("/cart/items/:id", guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { quantity } = z.object({ quantity: z.number().int().min(1).max(50) }).parse(req.body);
    const cid = await cartId(req.user!.id);
    const { data } = await app.db.admin.from("cart_items").update({ quantity }).eq("id", id).eq("cart_id", cid).select().maybeSingle();
    if (!data) throw notFound("Cart item not found.");
    return ok(data);
  });
  app.delete("/cart/items/:id", guard, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const cid = await cartId(req.user!.id);
    await app.db.admin.from("cart_items").delete().eq("id", id).eq("cart_id", cid);
    return ok({ deleted: true });
  });
}
