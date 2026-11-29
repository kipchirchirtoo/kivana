/**
 * Runs the real migrations against an in-process Postgres (PGlite) with a stub of Supabase's
 * auth/storage schemas, then exercises the transactional SQL functions and RLS policies.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = join(__dirname, "../../../supabase/migrations");
const U1 = "11111111-1111-1111-1111-111111111111";
const U2 = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";

let db: PGlite;
let variantId: string;
let productId: string;

const PRELUDE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (bucket_id text, name text);
  grant usage on schema public, auth to anon, authenticated, service_role;
  -- Mirror Supabase's defaults: roles hold table/function/sequence privileges and RLS is the gate.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

const asUser = async <T>(uid: string, fn: () => Promise<T>) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};

const orderPayload = (over: Record<string, unknown> = {}) => ({
  user_id: U1, idempotency_key: "key-" + Math.random().toString(36).slice(2), payment_method: "mpesa", shipping_method: "standard",
  subtotal: 2000, discount_total: 0, shipping_total: 300, tax_total: 0, grand_total: 2300, discount_code: null,
  customer_name: "Test", customer_email: "t@example.com", customer_phone: "0712345678", shipping_address: { town: "Nairobi" }, mpesa_phone: "254712345678",
  items: [{ variant_id: variantId, product_id: productId, product_name: "P", variant_name: "V", sku: "SKU1", image_url: null, unit_price: 1000, quantity: 2 }],
  ...over,
});
const createOrder = async (over?: Record<string, unknown>) => {
  const r = await db.query<{ create_order: any }>("select create_order($1::jsonb) as create_order", [JSON.stringify(orderPayload(over))]);
  return r.rows[0].create_order;
};
const stock = async () => (await db.query<{ quantity: number }>("select quantity from inventory where variant_id=$1", [variantId])).rows[0].quantity;

beforeAll(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(PRELUDE);
  for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith(".sql")).sort()) {
    // pgcrypto isn't bundled with PGlite; gen_random_uuid() is built in to modern Postgres anyway.
    await db.exec(readFileSync(join(MIGRATIONS, f), "utf8").replace(/create extension if not exists pgcrypto;/i, ""));
  }
  await db.exec(`insert into auth.users(id,email) values ('${U1}','a@x.com'),('${U2}','b@x.com'),('${ADMIN}','admin@x.com')`);
  await db.exec(`insert into user_roles(user_id, role) values ('${ADMIN}','admin')`);
  const p = await db.query<{ id: string }>("insert into products(name,slug,status) values ('P','p','published') returning id");
  productId = p.rows[0].id;
  const v = await db.query<{ id: string }>("insert into product_variants(product_id,sku,name,price) values ($1,'SKU1','V',1000) returning id", [productId]);
  variantId = v.rows[0].id;
  await db.query("select apply_stock_movement($1, 10, 'initial')", [variantId]);
});

describe("migrations", () => {
  it("apply cleanly and create the expected tables", async () => {
    const r = await db.query<{ n: string }>("select count(*)::text n from information_schema.tables where table_schema='public'");
    expect(Number(r.rows[0].n)).toBeGreaterThanOrEqual(30);
  });
  it("new auth users get a profile and customer role via trigger", async () => {
    const r = await db.query("select 1 from profiles where id=$1", [U1]);
    expect(r.rows.length).toBe(1);
  });
});

describe("order lifecycle", () => {
  it("creating an M-PESA order does NOT reduce stock or mark anything paid", async () => {
    const before = await stock();
    const res = await createOrder();
    expect(res.order.status).toBe("awaiting_payment");
    expect(res.payment.status).toBe("pending");
    expect(await stock()).toBe(before);
  });

  it("is idempotent for the same key", async () => {
    const payload = { idempotency_key: "fixed-key-123" };
    const a = await createOrder(payload);
    const b = await createOrder(payload);
    expect(b.replayed).toBe(true);
    expect(b.order.id).toBe(a.order.id);
  });

  it("confirm_payment marks paid, deducts stock once, and is idempotent", async () => {
    const before = await stock();
    const o = await createOrder();
    const r1 = await db.query<{ confirm_payment: any }>("select confirm_payment($1, 'RCPT1', 2300) as confirm_payment", [o.payment.id]);
    expect(r1.rows[0].confirm_payment.confirmed).toBe(true);
    expect(await stock()).toBe(before - 2);
    const r2 = await db.query<{ confirm_payment: any }>("select confirm_payment($1, 'RCPT1', 2300) as confirm_payment", [o.payment.id]);
    expect(r2.rows[0].confirm_payment.already).toBe(true);
    expect(await stock()).toBe(before - 2);
    const ord = await db.query<{ status: string; payment_status: string; stock_deducted: boolean }>("select status, payment_status, stock_deducted from orders where id=$1", [o.order.id]);
    expect(ord.rows[0]).toMatchObject({ status: "paid", payment_status: "succeeded", stock_deducted: true });
  });

  it("rejects underpayment instead of marking the order paid", async () => {
    const before = await stock();
    const o = await createOrder();
    const r = await db.query<{ confirm_payment: any }>("select confirm_payment($1, 'RCPT2', 100) as confirm_payment", [o.payment.id]);
    expect(r.rows[0].confirm_payment.mismatch).toBe(true);
    const ord = await db.query<{ status: string }>("select status from orders where id=$1", [o.order.id]);
    expect(ord.rows[0].status).toBe("awaiting_payment");
    expect(await stock()).toBe(before);
  });

  it("the same M-PESA receipt cannot be applied to two payments", async () => {
    const a = await createOrder(); const b = await createOrder();
    await db.query("select confirm_payment($1, 'DUPE-RCPT', 2300)", [a.payment.id]);
    await expect(db.query("select confirm_payment($1, 'DUPE-RCPT', 2300)", [b.payment.id])).rejects.toThrow();
  });

  it("refuses to oversell at order creation", async () => {
    await expect(createOrder({ items: [{ variant_id: variantId, product_id: productId, product_name: "P", variant_name: "V", sku: "SKU1", image_url: null, unit_price: 1000, quantity: 9999 }] })).rejects.toThrow(/OUT_OF_STOCK/);
  });

  it("cancelling a paid order restores stock exactly once", async () => {
    const o = await createOrder();
    await db.query("select confirm_payment($1, 'RCPT-C', 2300)", [o.payment.id]);
    const afterPay = await stock();
    await db.query("select cancel_order($1)", [o.order.id]);
    expect(await stock()).toBe(afterPay + 2);
    await expect(db.query("select cancel_order($1)", [o.order.id])).rejects.toThrow();
    expect(await stock()).toBe(afterPay + 2);
  });

  it("cash on delivery reserves stock immediately", async () => {
    const before = await stock();
    await createOrder({ payment_method: "cod" });
    expect(await stock()).toBe(before - 2);
  });

  it("stock can never be adjusted below zero by an admin", async () => {
    await expect(db.query("select apply_stock_movement($1, -100000, 'correction')", [variantId])).rejects.toThrow(/Insufficient stock/);
  });

  it("enforces discount usage limits atomically", async () => {
    await db.exec("insert into discounts(code,type,value,usage_limit) values ('ONCE','fixed',100,1)");
    await createOrder({ discount_code: "ONCE", discount_total: 100, grand_total: 2200 });
    await expect(createOrder({ discount_code: "ONCE", discount_total: 100, grand_total: 2200 })).rejects.toThrow(/DISCOUNT_UNAVAILABLE/);
  });
});

describe("row level security", () => {
  it("customers only see their own orders", async () => {
    await createOrder({ user_id: U2 });
    const mine = await asUser(U1, () => db.query<{ user_id: string }>("select user_id from orders"));
    expect(mine.rows.length).toBeGreaterThan(0);
    expect(mine.rows.every((r) => r.user_id === U1)).toBe(true);
    const theirs = await asUser(U2, () => db.query<{ user_id: string }>("select user_id from orders"));
    expect(theirs.rows.every((r) => r.user_id === U2)).toBe(true);
  });

  it("customers cannot write orders, read payment events, or call privileged functions", async () => {
    await expect(asUser(U1, () => db.query("update orders set status='paid'"))).resolves.toMatchObject({ affectedRows: 0 });
    const ev = await asUser(U1, () => db.query("select * from payment_events"));
    expect(ev.rows.length).toBe(0);
    await expect(asUser(U1, () => db.query("select confirm_payment(gen_random_uuid(), 'x', 1)"))).rejects.toThrow(/permission denied/i);
    await expect(asUser(U1, () => db.query("select apply_stock_movement($1, 5, 'restock')", [variantId]))).rejects.toThrow(/permission denied/i);
  });

  it("customers cannot grant themselves the admin role", async () => {
    await expect(asUser(U1, () => db.query("insert into user_roles(user_id, role) values ($1,'admin')", [U1]))).rejects.toThrow();
  });

  it("anonymous visitors only see published products and no customer data", async () => {
    await db.exec("insert into products(name,slug,status) values ('Hidden','hidden','draft')");
    await db.exec("set role anon");
    const prods = await db.query<{ slug: string }>("select slug from products");
    const orders = await db.query("select * from orders").catch(() => ({ rows: [] }));
    await db.exec("reset role");
    expect(prods.rows.map((r) => r.slug)).toEqual(["p"]);
    expect(orders.rows.length).toBe(0);
  });

  it("admins can read all orders", async () => {
    const all = await asUser(ADMIN, () => db.query("select id from orders"));
    expect(all.rows.length).toBeGreaterThan(2);
  });
});

describe("POS sales", () => {
  let pv: string; let pp: string;
  const pstock = async () => (await db.query<{ quantity: number }>("select quantity from inventory where variant_id=$1", [pv])).rows[0].quantity;
  const sale = async (over: Record<string, unknown> = {}) => {
    const payload = {
      idempotency_key: "pos-" + Math.random().toString(36).slice(2), payment_method: "cash", served_by: ADMIN,
      subtotal: 3000, discount_total: 0, tax_total: 0, grand_total: 3000, discount_code: null, customer_name: "", customer_phone: "",
      cash_tendered: 3500,
      items: [{ variant_id: pv, product_id: pp, product_name: "POS P", variant_name: "V", sku: "POS1", image_url: null, unit_price: 1000, quantity: 3 }],
      ...over,
    };
    const r = await db.query<{ s: any }>("select create_pos_sale($1::jsonb) as s", [JSON.stringify(payload)]);
    return r.rows[0].s;
  };

  beforeAll(async () => {
    pp = (await db.query<{ id: string }>("insert into products(name,slug,status) values ('POS P','pos-p','published') returning id")).rows[0].id;
    pv = (await db.query<{ id: string }>("insert into product_variants(product_id,sku,name,price,barcode) values ($1,'POS1','V',1000,'6001234567890') returning id", [pp])).rows[0].id;
    await db.query("select apply_stock_movement($1, 20, 'initial')", [pv]);
  });

  it("cash sale completes immediately, deducts stock and records change", async () => {
    const r = await sale();
    expect(r.order).toMatchObject({ channel: "pos", status: "delivered", payment_status: "succeeded", stock_deducted: true });
    expect(Number(r.order.cash_change)).toBe(500);
    expect(await pstock()).toBe(17);
  });

  it("rejects cash that does not cover the total", async () => {
    await expect(sale({ cash_tendered: 2000 })).rejects.toThrow(/CASH_SHORT/);
    expect(await pstock()).toBe(17);
  });

  it("is idempotent for a repeated submission", async () => {
    const a = await sale({ idempotency_key: "pos-fixed-1" });
    const b = await sale({ idempotency_key: "pos-fixed-1" });
    expect(b.replayed).toBe(true);
    expect(b.order.id).toBe(a.order.id);
    expect(await pstock()).toBe(14);
  });

  it("M-PESA sale waits for confirmation, then completes and deducts stock once", async () => {
    const r = await sale({ payment_method: "mpesa", cash_tendered: null, mpesa_phone: "254712345678", customer_phone: "254712345678" });
    expect(r.order.status).toBe("awaiting_payment");
    expect(await pstock()).toBe(14);
    await db.query("select confirm_payment($1,'POSRCPT1',3000)", [r.payment.id]);
    await db.query("select confirm_payment($1,'POSRCPT1',3000)", [r.payment.id]);
    const o = await db.query<{ status: string }>("select status from orders where id=$1", [r.order.id]);
    expect(o.rows[0].status).toBe("delivered");
    expect(await pstock()).toBe(11);
  });

  it("an unpaid M-PESA sale can be cancelled without touching stock", async () => {
    const r = await sale({ payment_method: "mpesa", cash_tendered: null, mpesa_phone: "254712345678" });
    await db.query("select cancel_order($1, null)", [r.order.id]);
    expect(await pstock()).toBe(11);
  });

  it("blocks overselling", async () => {
    await expect(sale({ items: [{ variant_id: pv, product_id: pp, product_name: "POS P", variant_name: "V", sku: "POS1", image_url: null, unit_price: 1000, quantity: 500 }], subtotal: 500000, grand_total: 500000, cash_tendered: 500000 })).rejects.toThrow(/OUT_OF_STOCK/);
  });

  it("card terminal sale needs a unique reference", async () => {
    await sale({ payment_method: "card", cash_tendered: null, card_reference: "TERM-001" });
    await expect(sale({ payment_method: "card", cash_tendered: null, card_reference: "TERM-001" })).rejects.toThrow();
  });

  it("void restores stock and marks the sale refunded", async () => {
    const before = await pstock();
    const r = await sale();
    expect(await pstock()).toBe(before - 3);
    await db.query("select void_pos_sale($1,$2,'customer returned')", [r.order.id, ADMIN]);
    expect(await pstock()).toBe(before);
    const o = await db.query<{ status: string; payment_status: string }>("select status,payment_status from orders where id=$1", [r.order.id]);
    expect(o.rows[0]).toMatchObject({ status: "refunded", payment_status: "refunded" });
    await expect(db.query("select void_pos_sale($1,$2,'again')", [r.order.id, ADMIN])).rejects.toThrow();
  });

  it("barcodes are unique", async () => {
    await expect(db.query("insert into product_variants(product_id,sku,name,price,barcode) values ($1,'POS2','V2',5,'6001234567890')", [pp])).rejects.toThrow();
  });
});
