import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { paginationSchema, reviewInputSchema } from "@kivana/shared";
import { conflict, notFound } from "../utils/errors";
import { ok, pageMeta, range } from "../utils/respond";

export async function reviewRoutes(app: FastifyInstance) {
  app.get("/products/:id/reviews", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const p = paginationSchema.parse(req.query);
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await app.db.admin.from("reviews")
      .select("id,rating,title,body,is_verified_purchase,created_at,profile:profiles(full_name)", { count: "exact" })
      .eq("product_id", id).eq("is_approved", true).order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    // Only first name + initial is exposed publicly.
    const shaped = (data ?? []).map((r: any) => {
      const [first, last] = String(r.profile?.full_name ?? "Customer").split(" ");
      const { profile: _p, ...rest } = r;
      return { ...rest, author: last ? `${first} ${last[0]}.` : first };
    });
    return ok(shaped, pageMeta(p.page, p.pageSize, count));
  });

  /** Reviews are held for moderation; "verified purchase" is derived from real paid orders, never client input. */
  app.post("/products/:id/reviews", { preHandler: app.requireUser }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const b = reviewInputSchema.parse(req.body);
    const { data: product } = await app.db.admin.from("products").select("id").eq("id", id).eq("status", "published").maybeSingle();
    if (!product) throw notFound("Product not found.");
    const { data: paidOrders } = await app.db.admin.from("orders").select("id")
      .eq("user_id", req.user!.id).in("status", ["paid", "processing", "shipped", "delivered"]);
    const orderIds = (paidOrders ?? []).map((o) => o.id);
    const { count: boughtCount } = orderIds.length
      ? await app.db.admin.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", id).in("order_id", orderIds)
      : { count: 0 };
    const { error } = await app.db.admin.from("reviews").insert({
      product_id: id, user_id: req.user!.id, rating: b.rating, title: b.title ?? null, body: b.body,
      is_verified_purchase: (boughtCount ?? 0) > 0, is_approved: false,
    });
    if (error?.code === "23505") throw conflict("You have already reviewed this product.");
    if (error) throw error;
    return ok({ submitted: true, message: "Thanks! Your review will appear once it has been approved." });
  });
}
