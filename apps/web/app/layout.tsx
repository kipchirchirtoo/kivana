import type { Metadata, Viewport } from "next";
import { Newsreader, Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/utils";
import { StoreChrome } from "@/components/layout/store-chrome";

const serif = Newsreader({ subsets: ["latin"], weight: ["300", "400"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

// Store settings (logo, announcement, contact) come from the API at request time. The API is not reachable
// while building on Vercel, so never bake those values into static pages.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: s.seo.title, template: `%s | ${s.store.brandName}` },
    description: s.seo.description,
    openGraph: { type: "website", siteName: s.store.brandName, title: s.seo.title, description: s.seo.description, locale: "en_KE" },
    twitter: { card: "summary_large_image" },
  };
}
export const viewport: Viewport = { themeColor: "#fbf8fc", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-cocoa focus:p-3 focus:text-ivory">Skip to content</a>
          <StoreChrome settings={settings}>{children}</StoreChrome>
        </Providers>
      </body>
    </html>
  );
}
