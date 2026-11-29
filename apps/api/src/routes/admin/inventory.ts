import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { inventoryAdjustmentSchema, LOW_STOCK_DEFAULT_THRESHOLD, paginationSchema } from "@kivana/shared";
import { badRequest } from "../../utils/errors";
import { ok, pageMeta, range } from "../../utils/respond";
import { audit } from "../../services/audit";

export async function adminInventoryRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  app.get("/inventory", async (req) => {
    const q = z.object({ lowOnly: z.enum(["true", "false"]).optional() }).parse(req.query);
    const { data, error } = await db.from("inventory")
      .select("variant_id,quantity,low_stock_threshold,variant:product_variants(id,name,sku,is_active,product:products(id,name,status))");
    if (error) throw error;
    let rows = (data ?? []).filter((r: any) => r.variant?.product?.status !== "archived").map((r: any) => ({
      ...r, isLow: r.quantity <= (r.low_stock_threshold ?? LOW_STOCK_DEFAULT_THRESHOLD),
    }));
    if (q.lowOnly === "true") rows = rows.filter((r) => r.isLow);
    rows.sort((a, b) => a.quantity - b.quantity);
    return ok(rows);
  });

  app.get("/inventory/movements", async (req) => {
    const p = paginationSchema.extend({ variantId: z.string().uuid().optional() }).parse(req.query);
    let query = db.from("inventory_movements")
      .select("*,variant:product_variants(name,sku,product:products(name))", { count: "exact" });
    if (p.variantId) query = query.eq("variant_id", p.variantId);
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    return ok(data, pageMeta(p.page, p.pageSize, count));
  });

  app.post("/inventory/adjustments", async (req) => {
    const b = inventoryAdjustmentSchema.parse(req.body);
    const { data, error } = await db.rpc("apply_stock_movement", {
      p_variant: b.variantId, p_delta: b.delta, p_reason: b.reason, p_note: b.note ?? null, p_order: null, p_actor: req.user!.id,
    });
    if (error) {
      if (error.message.includes("Insufficient stock")) throw badRequest("That would take stock below zero.");
      throw error;
    }
    await audit(req, "inventory.adjust", "variant", b.variantId, b);
    return ok({ quantity: data });
  });

  app.patch("/inventory/:variantId/threshold", async (req) => {
    const { variantId } = z.object({ variantId: z.string().uuid() }).parse(req.params);
    const { threshold } = z.object({ threshold: z.number().int().min(0) }).parse(req.body);
    await db.from("inventory").update({ low_stock_threshold: threshold }).eq("variant_id", variantId);
    return ok({ updated: true });
  });
}
