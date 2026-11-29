import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { LOW_STOCK_DEFAULT_THRESHOLD } from "@kivana/shared";
import { ok } from "../../utils/respond";
import { num } from "../../utils/case";
import { toCsv } from "../../utils/csv";
import { notIn, staffIds } from "../../services/staff-session";

type Period = "day" | "week" | "month" | "year";
const REVENUE_STATUSES = ["paid", "processing", "shipped", "delivered"];

const bucketKey = (iso: string, period: Period) => {
  const d = new Date(iso);
  if (period === "year") return `${d.getUTCFullYear()}`;
  if (period === "month") return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  if (period === "week") {
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); // Monday
    return t.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
};

export async function adminReportRoutes(app: FastifyInstance) {
  const db = app.db.admin;

  async function lowStock() {
    const { data } = await db.from("inventory")
      .select("variant_id,quantity,low_stock_threshold,variant:product_variants(name,sku,is_active,product:products(name,status))");
    return (data ?? []).filter((r: any) => r.variant?.is_active && r.variant?.product?.status !== "archived"
      && r.quantity <= (r.low_stock_threshold ?? LOW_STOCK_DEFAULT_THRESHOLD));
  }

  app.get("/dashboard", async () => {
    const { data: orders } = await db.from("orders")
      .select("id,order_number,status,payment_status,grand_total,created_at,customer_name,user_id").order("created_at", { ascending: false }).limit(10000);
    const all = orders ?? [];
    const revenueOrders = all.filter((o) => o.payment_status === "succeeded" && REVENUE_STATUSES.includes(o.status));
    const totalRevenue = revenueOrders.reduce((s, o) => s + num(o.grand_total), 0);

    const since = new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
    const byDay = new Map<string, number>();
    for (let i = 29; i >= 0; i--) byDay.set(new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10), 0);
    for (const o of revenueOrders) { const k = o.created_at.slice(0, 10); if (k >= since && byDay.has(k)) byDay.set(k, byDay.get(k)! + num(o.grand_total)); }

    const staff = await staffIds(db);
    let custQ = db.from("profiles").select("id", { count: "exact", head: true });
    if (staff.length) custQ = custQ.not("id", "in", notIn(staff));
    const { count: customers } = await custQ;
    const { data: top } = await db.from("products").select("id,name,slug,sales_count").order("sales_count", { ascending: false }).limit(5);
    const low = await lowStock();

    return ok({
      totalRevenue, totalOrders: all.length,
      pendingOrders: all.filter((o) => ["pending", "awaiting_payment"].includes(o.status)).length,
      completedOrders: all.filter((o) => o.status === "delivered").length,
      averageOrderValue: revenueOrders.length ? totalRevenue / revenueOrders.length : 0,
      totalCustomers: customers ?? 0,
      lowStockCount: low.length,
      bestSellers: (top ?? []).filter((p) => p.sales_count > 0),
      revenueByDay: [...byDay.entries()].map(([date, revenue]) => ({ date, revenue })),
      recentOrders: all.slice(0, 8),
    });
  });

  const analyticsQuery = z.object({ period: z.enum(["day", "week", "month", "year"]).default("day"), from: z.string().optional(), to: z.string().optional() });

  async function analytics(q: z.infer<typeof analyticsQuery>) {
    const from = q.from ?? new Date(Date.now() - 89 * 86400_000).toISOString();
    let oq = db.from("orders").select("id,status,payment_status,payment_method,grand_total,created_at,user_id,channel").gte("created_at", from).limit(20000);
    if (q.to) oq = oq.lte("created_at", q.to);
    const { data: orders } = await oq;
    const rev = (orders ?? []).filter((o) => o.payment_status === "succeeded" && REVENUE_STATUSES.includes(o.status));

    const series = new Map<string, { revenue: number; orders: number }>();
    for (const o of orders ?? []) {
      const k = bucketKey(o.created_at, q.period);
      const e = series.get(k) ?? { revenue: 0, orders: 0 };
      e.orders += 1;
      if (rev.includes(o)) e.revenue += num(o.grand_total);
      series.set(k, e);
    }
    const paymentBreakdown: Record<string, { orders: number; revenue: number }> = {};
    for (const o of rev) {
      const e = (paymentBreakdown[o.payment_method] ??= { orders: 0, revenue: 0 });
      e.orders += 1; e.revenue += num(o.grand_total);
    }

    const channelBreakdown: Record<string, { orders: number; revenue: number }> = {};
    for (const o of rev) {
      const e = (channelBreakdown[o.channel ?? "online"] ??= { orders: 0, revenue: 0 });
      e.orders += 1; e.revenue += num(o.grand_total);
    }

    const ids = rev.map((o) => o.id);
    const perf = new Map<string, { name: string; units: number; revenue: number }>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data: items } = await db.from("order_items").select("product_id,product_name,quantity,line_total").in("order_id", ids.slice(i, i + 200));
      for (const it of items ?? []) {
        const k = it.product_id ?? it.product_name;
        const e = perf.get(k) ?? { name: it.product_name, units: 0, revenue: 0 };
        e.units += it.quantity; e.revenue += num(it.line_total); perf.set(k, e);
      }
    }
    const staff = await staffIds(db);
    let growthQ = db.from("profiles").select("created_at").gte("created_at", from);
    if (staff.length) growthQ = growthQ.not("id", "in", notIn(staff));
    const { data: profiles } = await growthQ;
    const growth = new Map<string, number>();
    for (const p of profiles ?? []) { const k = bucketKey(p.created_at, q.period); growth.set(k, (growth.get(k) ?? 0) + 1); }

    return {
      revenueSeries: [...series.entries()].sort().map(([date, v]) => ({ date, ...v })),
      productPerformance: [...perf.values()].sort((a, b) => b.revenue - a.revenue),
      customerGrowth: [...growth.entries()].sort().map(([date, signups]) => ({ date, signups })),
      paymentBreakdown: Object.entries(paymentBreakdown).map(([method, v]) => ({ method, ...v })),
      channelBreakdown: Object.entries(channelBreakdown).map(([channel, v]) => ({ channel, ...v })),
    };
  }

  app.get("/analytics", async (req) => ok(await analytics(analyticsQuery.parse(req.query))));

  app.get("/reports/export", async (req, reply) => {
    const { type, ...rest } = z.object({ type: z.enum(["revenue", "products", "payments", "inventory", "customers"]) }).merge(analyticsQuery).parse(req.query);
    let csv = "";
    if (type === "inventory") {
      const { data } = await db.from("inventory").select("quantity,low_stock_threshold,variant:product_variants(sku,name,product:products(name))");
      csv = toCsv(["Product", "Variant", "SKU", "Quantity", "Low-stock threshold"],
        (data ?? []).map((r: any) => [r.variant?.product?.name, r.variant?.name, r.variant?.sku, r.quantity, r.low_stock_threshold]));
    } else if (type === "customers") {
      const staff = await staffIds(db);
      let exportQ = db.from("profiles").select("email,full_name,phone,created_at,is_active");
      if (staff.length) exportQ = exportQ.not("id", "in", notIn(staff));
      const { data } = await exportQ;
      csv = toCsv(["Email", "Name", "Phone", "Joined", "Active"], (data ?? []).map((p) => [p.email, p.full_name, p.phone, p.created_at, p.is_active]));
    } else {
      const a = await analytics(rest);
      if (type === "revenue") csv = toCsv(["Period", "Revenue (KES)", "Orders"], a.revenueSeries.map((r) => [r.date, r.revenue, r.orders]));
      if (type === "products") csv = toCsv(["Product", "Units", "Revenue (KES)"], a.productPerformance.map((r) => [r.name, r.units, r.revenue]));
      if (type === "payments") csv = toCsv(["Method", "Orders", "Revenue (KES)"], a.paymentBreakdown.map((r) => [r.method, r.orders, r.revenue]));
    }
    return reply.header("Content-Type", "text/csv; charset=utf-8").header("Content-Disposition", `attachment; filename="kivana-${type}.csv"`).send(csv);
  });
}
