import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { newsletterSchema } from "@kivana/shared";
import { getAllSettings } from "../services/settings";
import { ok } from "../utils/respond";

export async function publicRoutes(app: FastifyInstance) {
  app.get("/settings/public", async () => ok(await getAllSettings(app.db.admin, true)));

  app.get("/content/home", async () => {
    const [{ data: sections }, { data: testimonials }, { data: ingredients }, { data: categories }] = await Promise.all([
      app.db.admin.from("homepage_sections").select("key,content,is_active,sort_order").eq("is_active", true).order("sort_order"),
      app.db.admin.from("testimonials").select("id,author_name,body,rating,is_verified_purchase").eq("is_published", true).order("sort_order"),
      app.db.admin.from("ingredients").select("id,name,description,image_url,is_confirmed").eq("is_confirmed", true).order("name"),
      app.db.admin.from("categories").select("id,name,slug,description,image_url").eq("is_active", true).order("sort_order"),
    ]);
    return ok({
      sections: Object.fromEntries((sections ?? []).map((s) => [s.key, s.content])),
      testimonials: testimonials ?? [], ingredients: ingredients ?? [], categories: categories ?? [],
    });
  });

  /** Admin-editable long-form pages (about, policies). Only whitelisted keys are readable. */
  app.get("/content/page/:key", async (req) => {
    const { key } = z.object({ key: z.string().regex(/^(about|policy_(shipping|returns|privacy|terms))$/) }).parse(req.params);
    const { data } = await app.db.admin.from("homepage_sections").select("content").eq("key", key).maybeSingle();
    return ok(data?.content ?? null);
  });

  app.get("/content/faqs", async () => {
    const { data } = await app.db.admin.from("faqs").select("id,question,answer").eq("is_published", true).order("sort_order");
    return ok(data ?? []);
  });

  app.post("/newsletter", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (req) => {
    const { email } = newsletterSchema.parse(req.body);
    const { error } = await app.db.admin.from("newsletter_subscribers").insert({ email: email.toLowerCase() });
    if (error && error.code !== "23505") throw error; // already subscribed is a success from the user's view
    return ok({ subscribed: true });
  });

  app.get("/shipping/zones", async () => {
    const [{ data: zones }, { data: rates }] = await Promise.all([
      app.db.admin.from("shipping_zones").select("id,name,country,counties").eq("active", true),
      app.db.admin.from("shipping_rates").select("zone_id,method,label,fee,free_threshold,estimated_days").eq("active", true),
    ]);
    return ok({ zones: zones ?? [], rates: rates ?? [] });
  });
}
