import { serverApi } from "./api";
import type { PublicSettings } from "@/types";

/** Fallbacks keep the site rendering if the API is briefly unreachable. Real values always come from the database. */
export const FALLBACK_SETTINGS: PublicSettings = {
  store: { brandName: "KIVANA CARE", logoUrl: "/logo.png", email: null, phone: null, currency: "KES", address: "Superior Centre, GM4, Nairobi, Kenya",
    openingHours: [{ days: "Monday – Saturday", hours: "9:30 AM – 6:00 PM" }, { days: "Sunday", hours: "Closed" }] },
  announcement: { enabled: false, messages: [] },
  social: { instagram: "https://www.instagram.com/kivanacare", tiktok: null, facebook: null, whatsapp: null },
  footer: { blurb: "Kenyan-made skincare and body care." },
  contact: { email: null, phone: null, whatsapp: null, mapUrl: null },
  brand_story: { heading: "Made in Kenya. Made for your skin.", body: "", founder: "Chebet Ronoh" },
  payments: { mpesa: true, card: false, cod: false },
  shipping: { freeThreshold: null, internationalEnabled: false, pickupEnabled: true },
  tax: { ratePercent: 0, inclusive: true },
  seo: { title: "KIVANA CARE", description: "Premium Kenyan-made body care." },
  instagram: { handle: "kivanacare", images: [
    { url: "/images/instagram/launch-06.jpg", link: "https://www.instagram.com/rono.h/p/DWtzVp9jU3z/" },
    { url: "/images/instagram/men-07.jpg", link: "https://www.instagram.com/rono.h/p/DW_qYuejZiU/" },
    { url: "/images/instagram/founder-02.jpg", link: "https://www.instagram.com/rono.h/p/DYB8j5yjSbF/" },
    { url: "/images/instagram/founder-07.jpg", link: "https://www.instagram.com/rono.h/p/DYB8j5yjSbF/" },
    { url: "/images/instagram/launch-02.jpg", link: "https://www.instagram.com/rono.h/p/DWtzVp9jU3z/" },
    { url: "/images/instagram/range-01.jpg", link: "https://www.instagram.com/kivanacare/p/DZmCXknihYg/" },
  ] },
};

export async function getSettings(): Promise<PublicSettings> {
  const res = await serverApi<PublicSettings>("/settings/public", 30);
  return res ? { ...FALLBACK_SETTINGS, ...res.data } : FALLBACK_SETTINGS;
}
