import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  discountInputSchema, paginationSchema, settingsPatchSchema, shippingRateInputSchema, shippingZoneInputSchema,
} from "@kivana/shared";
import { conflict, notFound } from "../../utils/errors";
import { ok, pageMeta, range } from "../../utils/respond";
import { audit } from "../../services/audit";
import { getAllSettings, SETTING_DEFAULTS } from "../../services/settings";

const idParam = z.object({ id: z.string().uuid() });

/** Discounts, shipping, store settings and CMS-style content. */
export async function adminStoreRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  // ----- settings -----
  app.get("/settings", async () => ok(await getAllSettings(db, false)));
  app.patch("/settings", async (req) => {
    const body = settingsPatchSchema.parse(req.body);
    const unknown = Object.keys(body).filter((k) => !(k in SETTING_DEFAULTS));
    if (unknown.length) throw conflict(`Unknown setting: ${unknown.join(", ")}`, "UNKNOWN_SETTING");
    const rows = Object.entries(body).map(([key, value]) => ({ key, value: value as any, updated_at: new Date().toISOString() }));
    const { error } = await db.from("store_settings").upsert(rows);
    if (error) throw error;
    await audit(req, "settings.update", "settings", undefined, { keys: Object.keys(body) });
    return ok(await getAllSettings(db, false));
  });

  // ----- discounts -----
  const discountRow = (d: z.infer<typeof discountInputSchema>) => ({
    code: d.code, type: d.type, value: d.value, min_subtotal: d.minSubtotal, starts_at: d.startsAt ?? null,
    expires_at: d.expiresAt ?? null, usage_limit: d.usageLimit ?? null, is_active: d.isActive,
  });
  app.get("/discounts", async () => ok((await db.from("discounts").select("*").order("created_at", { ascending: false })).data ?? []));
  app.post("/discounts", async (req) => {
    const d = discountInputSchema.parse(req.body);
    const { data, error } = await db.from("discounts").insert(discountRow(d)).select().single();
    if (error) { if (error.code === "23505") throw conflict("That code already exists."); throw error; }
    await audit(req, "discount.create", "discount", data.id);
    return ok(data);
  });
  app.patch("/discounts/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const d = discountInputSchema.parse(req.body);
    const { data, error } = await db.from("discounts").update(discountRow(d)).eq("id", id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return ok(data);
  });
  app.delete("/discounts/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    await db.from("discounts").update({ is_active: false }).eq("id", id); // deactivate; redemptions history is preserved
    return ok({ deactivated: true });
  });

  // ----- shipping -----
  app.get("/shipping", async () => {
    const [{ data: zones }, { data: rates }] = await Promise.all([db.from("shipping_zones").select("*").order("created_at"), db.from("shipping_rates").select("*")]);
    return ok({ zones: zones ?? [], rates: rates ?? [] });
  });
  app.post("/shipping/zones", async (req) => {
    const z_ = shippingZoneInputSchema.parse(req.body);
    const { data, error } = await db.from("shipping_zones").insert({ name: z_.name, country: z_.country, counties: z_.counties, active: z_.active, cod_available: z_.codAvailable }).select().single();
    if (error) throw error;
    return ok(data);
  });
  app.patch("/shipping/zones/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const z_ = shippingZoneInputSchema.parse(req.body);
    const { data, error } = await db.from("shipping_zones").update({ name: z_.name, country: z_.country, counties: z_.counties, active: z_.active, cod_available: z_.codAvailable }).eq("id", id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return ok(data);
  });
  app.delete("/shipping/zones/:id", async (req) => { await db.from("shipping_zones").delete().eq("id", idParam.parse(req.params).id); return ok({ deleted: true }); });
  app.post("/shipping/rates", async (req) => {
    const r = shippingRateInputSchema.parse(req.body);
    const { data, error } = await db.from("shipping_rates").insert({ zone_id: r.zoneId, method: r.method, label: r.label, fee: r.fee, free_threshold: r.freeThreshold ?? null, estimated_days: r.estimatedDays ?? null, active: r.active }).select().single();
    if (error) throw error;
    return ok(data);
  });
  app.patch("/shipping/rates/:id", async (req) => {
    const { id } = idParam.parse(req.params);
    const r = shippingRateInputSchema.parse(req.body);
    const { data, error } = await db.from("shipping_rates").update({ zone_id: r.zoneId, method: r.method, label: r.label, fee: r.fee, free_threshold: r.freeThreshold ?? null, estimated_days: r.estimatedDays ?? null, active: r.active }).eq("id", id).select().maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return ok(data);
  });
  app.delete("/shipping/rates/:id", async (req) => { await db.from("shipping_rates").delete().eq("id", idParam.parse(req.params).id); return ok({ deleted: true }); });

  // ----- homepage sections (hero, banners, featured collections ...) -----
  app.get("/content/sections", async () => ok((await db.from("homepage_sections").select("*").order("sort_order")).data ?? []));
  app.put("/content/sections/:key", async (req) => {
    const { key } = z.object({ key: z.string().min(1).max(60) }).parse(req.params);
    const b = z.object({ content: z.record(z.unknown()), isActive: z.boolean().default(true), sortOrder: z.number().int().default(0) }).parse(req.body);
    const { error } = await db.from("homepage_sections").upsert({ key, content: b.content as any, is_active: b.isActive, sort_order: b.sortOrder, updated_at: new Date().toISOString() });
    if (error) throw error;
    await audit(req, "content.section", "homepage_section", key);
    return ok({ saved: true });
  });

  // ----- testimonials (admin-authored only; never fabricated) -----
  const tSchema = z.object({ authorName: z.string().min(2).max(80), body: z.string().min(5).max(800), rating: z.number().int().min(1).max(5).nullable().optional(), isVerifiedPurchase: z.boolean().default(false), isPublished: z.boolean().default(false), sortOrder: z.number().int().default(0) });
  const tRow = (t: z.infer<typeof tSchema>) => ({ author_name: t.authorName, body: t.body, rating: t.rating ?? null, is_verified_purchase: t.isVerifiedPurchase, is_published: t.isPublished, sort_order: t.sortOrder });
  app.get("/testimonials", async () => ok((await db.from("testimonials").select("*").order("sort_order")).data ?? []));
  app.post("/testimonials", async (req) => { const { data, error } = await db.from("testimonials").insert(tRow(tSchema.parse(req.body))).select().single(); if (error) throw error; return ok(data); });
  app.patch("/testimonials/:id", async (req) => { const { data, error } = await db.from("testimonials").update(tRow(tSchema.parse(req.body))).eq("id", idParam.parse(req.params).id).select().maybeSingle(); if (error) throw error; if (!data) throw notFound(); return ok(data); });
  app.delete("/testimonials/:id", async (req) => { await db.from("testimonials").delete().eq("id", idParam.parse(req.params).id); return ok({ deleted: true }); });

  // ----- FAQs -----
  const fSchema = z.object({ question: z.string().min(3).max(300), answer: z.string().min(3).max(3000), sortOrder: z.number().int().default(0), isPublished: z.boolean().default(true) });
  const fRow = (f: z.infer<typeof fSchema>) => ({ question: f.question, answer: f.answer, sort_order: f.sortOrder, is_published: f.isPublished });
  app.get("/faqs", async () => ok((await db.from("faqs").select("*").order("sort_order")).data ?? []));
  app.post("/faqs", async (req) => { const { data, error } = await db.from("faqs").insert(fRow(fSchema.parse(req.body))).select().single(); if (error) throw error; return ok(data); });
  app.patch("/faqs/:id", async (req) => { const { data, error } = await db.from("faqs").update(fRow(fSchema.parse(req.body))).eq("id", idParam.parse(req.params).id).select().maybeSingle(); if (error) throw error; if (!data) throw notFound(); return ok(data); });
  app.delete("/faqs/:id", async (req) => { await db.from("faqs").delete().eq("id", idParam.parse(req.params).id); return ok({ deleted: true }); });

  // ----- review moderation -----
  app.get("/reviews", async (req) => {
    const p = paginationSchema.extend({ approved: z.enum(["true", "false"]).optional() }).parse(req.query);
    let q = db.from("reviews").select("*,product:products(name),profile:profiles(full_name,email)", { count: "exact" });
    if (p.approved) q = q.eq("is_approved", p.approved === "true");
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await q.order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok(data, pageMeta(p.page, p.pageSize, count));
  });
  app.patch("/reviews/:id", async (req) => {
    const { isApproved } = z.object({ isApproved: z.boolean() }).parse(req.body);
    await db.from("reviews").update({ is_approved: isApproved }).eq("id", idParam.parse(req.params).id);
    return ok({ isApproved });
  });
  app.delete("/reviews/:id", async (req) => { await db.from("reviews").delete().eq("id", idParam.parse(req.params).id); return ok({ deleted: true }); });

  app.get("/newsletter", async () => ok((await db.from("newsletter_subscribers").select("*").order("created_at", { ascending: false }).limit(1000)).data ?? []));
  app.get("/audit-logs", async (req) => {
    const p = paginationSchema.parse(req.query);
    const [from, to] = range(p.page, p.pageSize);
    const { data, count } = await db.from("audit_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
    return ok(data ?? [], pageMeta(p.page, p.pageSize, count));
  });
}
