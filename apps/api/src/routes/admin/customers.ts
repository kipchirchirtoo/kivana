import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { paginationSchema } from "@kivana/shared";
import { badRequest, notFound } from "../../utils/errors";
import { ok, pageMeta, range } from "../../utils/respond";
import { num, sanitizeSearch } from "../../utils/case";
import { audit } from "../../services/audit";
import { notIn, staffIds } from "../../services/staff-session";

export async function adminCustomerRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  app.get("/customers", async (req) => {
    const p = paginationSchema.extend({ q: z.string().optional() }).parse(req.query);
    const staff = await staffIds(db);
    let query = db.from("profiles").select("id,email,full_name,phone,is_active,created_at", { count: "exact" });
    if (staff.length) query = query.not("id", "in", notIn(staff)); // staff are managed under Staff & POS access
    if (p.q) { const s = sanitizeSearch(p.q); if (s) query = query.or(`email.ilike.%${s}%,full_name.ilike.%${s}%,phone.ilike.%${s}%`); }
    const [from, to] = range(p.page, p.pageSize);
    const { data, count, error } = await query.order("created_at", { ascending: false }).range(from, to);
    if (error) throw error;
    const ids = (data ?? []).map((c) => c.id);
    const { data: orders } = ids.length
      ? await db.from("orders").select("user_id,grand_total,payment_status,status").in("user_id", ids)
      : { data: [] as any[] };
    const spend = new Map<string, { total: number; count: number }>();
    for (const o of orders ?? []) {
      const e = spend.get(o.user_id) ?? { total: 0, count: 0 };
      e.count += 1;
      if (o.payment_status === "succeeded" && !["cancelled", "refunded"].includes(o.status)) e.total += num(o.grand_total);
      spend.set(o.user_id, e);
    }
    return ok((data ?? []).map((c) => ({ ...c, lifetimeSpend: spend.get(c.id)?.total ?? 0, orderCount: spend.get(c.id)?.count ?? 0 })), pageMeta(p.page, p.pageSize, count));
  });

  app.get("/customers/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { data: profile } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (!profile) throw notFound("Customer not found.");
    const [{ data: orders }, { data: addresses }] = await Promise.all([
      db.from("orders").select("id,order_number,status,payment_status,grand_total,created_at").eq("user_id", id).order("created_at", { ascending: false }),
      db.from("addresses").select("*").eq("user_id", id),
    ]);
    const lifetime = (orders ?? []).filter((o) => o.payment_status === "succeeded" && !["cancelled", "refunded"].includes(o.status)).reduce((s, o) => s + num(o.grand_total), 0);
    return ok({ profile, orders: orders ?? [], addresses: addresses ?? [], lifetimeSpend: lifetime });
  });

  app.patch("/customers/:id", async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    if (id === req.user!.id) throw badRequest("You can't change your own account status.");
    await db.from("profiles").update({ is_active: isActive }).eq("id", id);
    // Suspended accounts are rejected by the auth plugin on every request (profiles.is_active).
    await audit(req, isActive ? "customer.activate" : "customer.suspend", "customer", id);
    return ok({ isActive });
  });
}
