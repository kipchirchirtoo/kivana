/**
 * Seeds demo catalogue + configuration. Safe to re-run (upserts by slug/sku/key).
 * ALL prices, sizes and stock levels below are SAMPLE PLACEHOLDERS flagged is_sample_data=true.
 * Replace them in /admin before selling. No customer reviews or testimonials are seeded.
 */
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./env";

const env = loadEnv();
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: any }, what: string): NonNullable<T> => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data as NonNullable<T>;
};

const categories = [
  { name: "Body Butters", slug: "body-butters", description: "Rich, nourishing butters for dry and ashy skin.", sort_order: 1 },
  { name: "Body Scrubs", slug: "body-scrubs", description: "Polishing scrubs for smooth, soft-feeling skin.", sort_order: 2 },
  { name: "Cleansers", slug: "cleansers", description: "Gentle cleansing for face and body.", sort_order: 3 },
  { name: "Lotions & Oils", slug: "lotions-oils", description: "Lotions, brightening creams and body oils.", sort_order: 4 },
];

// Range-level ingredients named by the brand. They are NOT linked to specific products until the admin confirms formulations.
const ingredients = [
  ["Shea butter", "A rich plant butter widely used in body care for its moisturising, softening feel."],
  ["Cocoa butter", "A plant butter traditionally used in body care to help skin feel soft and nourished."],
  ["Carrot oil", "A plant-derived oil used in skincare for its nourishing feel."],
  ["Rosehip oil", "A lightweight plant oil commonly used in skincare routines."],
  ["Vitamin E", "An ingredient commonly used in skincare for its conditioning properties."],
  ["Jojoba oil", "A light, plant-derived oil that is popular in skincare for its non-greasy feel."],
  ["Turmeric", "A golden spice traditionally used in beauty rituals."],
  ["Vitamin C", "An ingredient commonly found in brightening-focused skincare."],
  ["Glutathione", "An ingredient found in some skincare products focused on a brighter-looking appearance."],
  ["Niacinamide", "A form of vitamin B3 common in modern skincare."],
];

const P = (cat: string, name: string, slug: string, short: string, price: number, extra: Partial<{ featured: boolean; badges: string[] }> = {}) =>
  ({ cat, name, slug, short, price, ...extra });

const products = [
  P("body-butters", "Peonies & Cashmere Body Butter", "peonies-cashmere-body-butter", "A soft, floral-scented body butter for hydrated-feeling skin.", 1500, { featured: true, badges: ["Bestseller"] }),
  P("body-butters", "Thick Shea Butter", "thick-shea-butter", "Dense, rich shea butter for dry and ashy skin.", 1200, { featured: true }),
  P("body-butters", "Whipped Shea Butter", "whipped-shea-butter", "Light, whipped texture that melts into skin.", 1300, { featured: true, badges: ["Bestseller"] }),
  P("body-scrubs", "Caramel Coffee Scrub", "caramel-coffee-scrub", "A polishing coffee scrub for smoother-feeling skin.", 1400, { featured: true }),
  P("body-scrubs", "Turmeric Body Scrub", "turmeric-body-scrub", "A turmeric body scrub for a fresh, polished feel.", 1400),
  P("cleansers", "African Black Soap", "african-black-soap", "Traditional-style black soap cleanser.", 800),
  P("cleansers", "Lactic Glow Wash", "lactic-glow-wash", "A gentle-feeling wash for a fresh, glowing look.", 1500, { badges: ["New"] }),
  P("lotions-oils", "Body Lotion", "body-lotion", "Everyday lotion for soft, comfortable skin.", 1100),
  P("lotions-oils", "Brightening Cream", "brightening-cream", "A cream designed for a brighter-looking appearance.", 1800),
  P("lotions-oils", "Body Oil", "body-oil", "A silky body oil for a healthy-looking sheen.", 1600),
];

/** Real Kivana photography (saved in apps/web/public/images). Sample products borrow the closest matching shot. */
const IG = "/images/instagram/";
const PRODUCT_IMAGES: Record<string, string> = {
  "peonies-cashmere-body-butter": IG + "launch-06.jpg",
  "thick-shea-butter": IG + "launch-02.jpg",
  "whipped-shea-butter": IG + "founder-06.jpg",
  "caramel-coffee-scrub": IG + "founder-02.jpg",
  "turmeric-body-scrub": IG + "range-02.jpg",
  "african-black-soap": IG + "founder-03.jpg",
  "lactic-glow-wash": "/images/product-glow-lactic.jpg",
  "body-lotion": IG + "range-03.jpg",
  "brightening-cream": IG + "founder-05.jpg",
  "body-oil": IG + "range-01.jpg",
};

async function main() {
  const cats = must(await db.from("categories").upsert(categories, { onConflict: "slug" }).select("id,slug"), "categories");
  const catId = new Map(cats.map((c) => [c.slug, c.id]));
  must(await db.from("ingredients").upsert(ingredients.map(([name, description]) => ({ name, description, is_confirmed: true })), { onConflict: "name" }).select("id"), "ingredients");

  for (const p of products) {
    const prod = must(await db.from("products").upsert({
      category_id: catId.get(p.cat), name: p.name, slug: p.slug, short_description: p.short,
      description: `${p.short}\n\nSAMPLE LISTING: description, size, price and ingredients are placeholders awaiting confirmation by the Kivana team.`,
      benefits: [], badges: p.badges ?? [], is_featured: p.featured ?? false, status: "published", is_sample_data: true,
    }, { onConflict: "slug" }).select("id").single(), `product ${p.slug}`);

    const img = PRODUCT_IMAGES[p.slug];
    if (img) {
      const has = await db.from("product_images").select("id").eq("product_id", prod.id).limit(1);
      if (!has.data?.length) must(await db.from("product_images").insert({ product_id: prod.id, url: img, alt: p.name, sort_order: 0 }), `image ${p.slug}`);
    }

    const sku = "SAMPLE-" + p.slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 40);
    const v = must(await db.from("product_variants").upsert({ product_id: prod.id, sku, name: "Standard", price: p.price, sort_order: 0 }, { onConflict: "sku" }).select("id").single(), `variant ${sku}`);
    const inv = await db.from("inventory").select("quantity").eq("variant_id", v.id).maybeSingle();
    if (!inv.data) must(await db.rpc("apply_stock_movement", { p_variant: v.id, p_delta: 25, p_reason: "initial", p_note: "Sample seed stock", p_order: null, p_actor: null }), "stock");
  }

  // Shipping (sample fees)
  const existingZones = must(await db.from("shipping_zones").select("id"), "zones");
  if (!existingZones.length) {
    const z = must(await db.from("shipping_zones").insert([
      { name: "Nairobi", country: "KE", counties: ["Nairobi"], active: true, cod_available: true },
      { name: "Rest of Kenya", country: "KE", counties: [], active: true, cod_available: false },
      { name: "International", country: "*", counties: [], active: true, cod_available: false },
    ]).select("id,name"), "zones insert");
    const id = (n: string) => z.find((x) => x.name === n)!.id;
    must(await db.from("shipping_rates").insert([
      { zone_id: id("Nairobi"), method: "standard", label: "Standard delivery (sample fee)", fee: 300, estimated_days: "1-2 days" },
      { zone_id: id("Nairobi"), method: "express", label: "Express delivery (sample fee)", fee: 500, estimated_days: "Same day" },
      { zone_id: id("Nairobi"), method: "pickup", label: "Pick up at Superior Centre, GM4", fee: 0, estimated_days: "Ready in 24h" },
      { zone_id: id("Rest of Kenya"), method: "standard", label: "Standard delivery (sample fee)", fee: 600, estimated_days: "2-4 days" },
      { zone_id: id("Rest of Kenya"), method: "pickup", label: "Pick up at Superior Centre, GM4", fee: 0, estimated_days: "Ready in 24h" },
      { zone_id: id("International"), method: "standard", label: "International shipping (sample fee)", fee: 3500, estimated_days: "7-14 days" },
    ]), "rates insert");
  }

  const settings: Record<string, unknown> = {
    payments: { mpesa: true, card: false, cod: false },
    shipping: { freeThreshold: null, internationalEnabled: false, pickupEnabled: true },
  };
  for (const [key, value] of Object.entries(settings)) {
    const ex = await db.from("store_settings").select("key").eq("key", key).maybeSingle();
    if (!ex.data) must(await db.from("store_settings").insert({ key, value }), `setting ${key}`);
  }

  const sections = [
    ["hero", { eyebrow: "Kenyan skincare & body care", headline: "Your Skin Deserves This.", body: "Hydrating, nourishing body care made in Kenya for soft, healthy-looking, glowing skin.", imageUrl: null, primaryCta: { label: "Shop Now", href: "/shop" }, secondaryCta: { label: "Discover Kivana", href: "/about" } }, 1],
    ["banners", { items: [] }, 2],
  ] as const;
  for (const [key, content, sort_order] of sections) {
    const ex = await db.from("homepage_sections").select("key").eq("key", key).maybeSingle();
    if (!ex.data) must(await db.from("homepage_sections").insert({ key, content, sort_order }), `section ${key}`);
  }

  const { count } = await db.from("faqs").select("id", { count: "exact", head: true });
  if (!count) {
    must(await db.from("faqs").insert([
      { question: "Where is the Kivana Care store?", answer: "Superior Centre, GM4, Nairobi, Kenya. Open Monday to Saturday, 9:30 AM to 6:00 PM. Closed on Sundays.", sort_order: 1 },
      { question: "Which payment methods do you accept?", answer: "M-PESA is available at checkout. Card payments and cash on delivery are shown when enabled by the store.", sort_order: 2 },
      { question: "How long does delivery take?", answer: "Delivery times depend on your location and are shown at checkout before you pay.", sort_order: 3 },
    ]), "faqs");
  }

  // Optional first admin: ADMIN_EMAIL + ADMIN_PASSWORD
  const email = process.env.ADMIN_EMAIL, password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const created = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Admin" } });
    let uid = created.data.user?.id;
    if (!uid) {
      const list = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      uid = list.data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
    }
    if (!uid) throw new Error("Could not create or find the admin user");
    must(await db.from("user_roles").upsert({ user_id: uid, role: "admin" }), "admin role");
    console.log(`Admin ready: ${email}`);
  } else {
    console.log("Skipped admin creation (set ADMIN_EMAIL and ADMIN_PASSWORD to create one).");
  }
  console.log("Seed complete. Remember: sample prices/stock are placeholders.");
}

main().catch((e) => { console.error(e); process.exit(1); });
