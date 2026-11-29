"use client";
import { usePathname } from "next/navigation";
import type { PublicSettings } from "@/types";
import { AnnouncementBar } from "./announcement-bar";
import { Header } from "./header";
import { Footer } from "./footer";
import { CartDrawer } from "./cart-drawer";

/** Storefront header/footer. The admin area renders its own chrome. */
export function StoreChrome({ settings, children }: { settings: PublicSettings; children: React.ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/admin") || path.startsWith("/pos")) return <main id="main">{children}</main>;
  return (
    <>
      {settings.announcement.enabled && <AnnouncementBar messages={settings.announcement.messages} />}
      <Header brand={settings.store.brandName} logoUrl={settings.store.logoUrl} />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer s={settings} />
      <CartDrawer />
    </>
  );
}
