import type { SupabaseClient } from "@supabase/supabase-js";

/** Keys that are safe to expose to the storefront. Everything else stays admin-only. */
export const PUBLIC_SETTING_KEYS = [
  "store", "announcement", "social", "footer", "contact", "brand_story", "payments", "shipping", "tax", "seo", "instagram",
] as const;

export const SETTING_DEFAULTS: Record<string, unknown> = {
  store: {
    brandName: "KIVANA CARE", logoUrl: "/logo.png", email: null, phone: null, currency: "KES",
    address: "Superior Centre, GM4, Nairobi, Kenya",
    openingHours: [
      { days: "Monday – Saturday", hours: "9:30 AM – 6:00 PM" },
      { days: "Sunday", hours: "Closed" },
    ],
  },
  announcement: { enabled: true, messages: ["Kenyan-made skincare for soft, glowing skin."], },
  social: { instagram: "https://www.instagram.com/kivanacare", tiktok: null, facebook: null, whatsapp: null },
  footer: { blurb: "Kenyan-made skincare and body care, designed for hydration, nourishment and healthy-looking skin." },
  contact: { email: null, phone: null, whatsapp: null, mapUrl: null },
  brand_story: {
    heading: "Made in Kenya. Made for your skin.",
    body: "Kivana Care is a Kenyan skincare and body-care brand founded by content creator and media personality Chebet Ronoh, created around hydration, nourishment and softness.",
    founder: "Chebet Ronoh",
  },
  payments: { mpesa: true, card: false, cod: false },
  shipping: { freeThreshold: null, internationalEnabled: false, pickupEnabled: true },
  tax: { ratePercent: 0, inclusive: true },
  seo: { title: "KIVANA CARE | Kenyan skincare & body care", description: "Premium Kenyan-made body butters, scrubs and cleansers." },
  instagram: {
    handle: "kivanacare",
    images: [
      { url: "/images/instagram/launch-06.jpg", link: "https://www.instagram.com/rono.h/p/DWtzVp9jU3z/" },
      { url: "/images/instagram/men-07.jpg", link: "https://www.instagram.com/rono.h/p/DW_qYuejZiU/" },
      { url: "/images/instagram/founder-02.jpg", link: "https://www.instagram.com/rono.h/p/DYB8j5yjSbF/" },
      { url: "/images/instagram/founder-07.jpg", link: "https://www.instagram.com/rono.h/p/DYB8j5yjSbF/" },
      { url: "/images/instagram/launch-02.jpg", link: "https://www.instagram.com/rono.h/p/DWtzVp9jU3z/" },
      { url: "/images/instagram/range-01.jpg", link: "https://www.instagram.com/kivanacare/p/DZmCXknihYg/" },
    ] as { url: string; link?: string }[],
  },
};

export async function getSetting<T = any>(db: SupabaseClient, key: string): Promise<T> {
  const { data } = await db.from("store_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value ?? SETTING_DEFAULTS[key] ?? {}) as T;
}

export async function getAllSettings(db: SupabaseClient, publicOnly: boolean) {
  const { data } = await db.from("store_settings").select("key,value");
  const merged: Record<string, unknown> = { ...SETTING_DEFAULTS };
  for (const r of data ?? []) merged[r.key] = r.value;
  if (!publicOnly) return merged;
  return Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, merged[k]]));
}
