import Link from "next/link";
import { Instagram } from "lucide-react";
import type { PublicSettings } from "@/types";
import { NewsletterForm } from "./newsletter-form";

/** Phia footer: light, generous, text-led, with a huge wordmark. */
export function Footer({ s }: { s: PublicSettings }) {
  const email = s.contact.email ?? s.store.email;
  const phone = s.contact.phone ?? s.store.phone;
  const [first, ...rest] = s.store.brandName.split(" ");
  const L = ({ href, children }: { href: string; children: React.ReactNode }) => <li><Link href={href} className="transition-opacity duration-200 hover:opacity-60">{children}</Link></li>;
  const H = ({ children }: { children: React.ReactNode }) => <p className="mb-4 font-sans text-[12px] font-medium tracking-[0.24px] text-cocoa">{children}</p>;
  return (
    <footer aria-label="Site footer" className="mt-24 w-full bg-ivory text-muted">
      <div className="container-page grid gap-12 border-t border-line py-16 text-[14px] leading-[22px] lg:grid-cols-[1.3fr_1fr_1fr_1.3fr] lg:py-24">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.store.logoUrl || "/logo.png"} alt={s.store.brandName} className="mb-8 h-16 w-auto" />
          <h2 className="font-serif text-[36px] font-light leading-none text-cocoa">Soft skin,<br /><em>made in Kenya.</em></h2>
          <p className="mt-5 max-w-sm">{s.footer.blurb}</p>
          {s.social.instagram && <a href={s.social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Follow Kivana on Instagram" className="mt-6 inline-flex h-11 w-11 items-center justify-center rounded-full border border-cocoa/20 text-cocoa transition-opacity hover:opacity-60"><Instagram className="h-4 w-4" /></a>}
        </div>
        <nav aria-label="Footer navigation">
          <H>Shopping</H>
          <ul className="space-y-2.5"><L href="/shop">All products</L><L href="/shop?category=body-butters">Body Butters</L><L href="/shop?category=body-scrubs">Body Scrubs</L><L href="/shop?category=cleansers">Cleansers</L><L href="/shop?category=lotions-oils">Lotions &amp; Oils</L></ul>
        </nav>
        <nav aria-label="Company and help">
          <H>Company</H>
          <ul className="space-y-2.5"><L href="/about">About Kivana</L><L href="/contact">Contact</L><L href="/faqs">FAQs</L><L href="/track-order">Track your order</L></ul>
          <div className="mt-8"><H>Policies</H></div>
          <ul className="space-y-2.5"><L href="/policies/shipping">Shipping &amp; delivery</L><L href="/policies/returns">Returns &amp; refunds</L><L href="/privacy-policy">Privacy</L><L href="/terms">Terms</L></ul>
        </nav>
        <div>
          <H>Visit us</H>
          <address className="space-y-1 not-italic">
            <p>{s.store.address}</p>
            {s.store.openingHours.map((h) => <p key={h.days}>{h.days}: {h.hours}</p>)}
            {phone && <p><a href={`tel:${phone}`} className="hover:opacity-60">{phone}</a></p>}
            {email && <p><a href={`mailto:${email}`} className="hover:opacity-60">{email}</a></p>}
          </address>
          <div className="mt-8"><H>Stay in touch</H></div>
          <NewsletterForm />
        </div>
      </div>
      <div aria-hidden className="select-none overflow-hidden border-t border-line px-4 text-center font-serif text-[22vw] font-light leading-[0.9] tracking-[-0.02em] text-cocoa/[0.06] lg:text-[16vw]">{first}<em> {rest.join(" ")}</em></div>
      <p className="px-4 py-6 text-center text-[12px]">© {new Date().getFullYear()} {s.store.brandName}. Made in Kenya. All prices in KES.</p>
    </footer>
  );
}
