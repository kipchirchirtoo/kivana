import type { Metadata } from "next";
import { Clock, Instagram, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Contact Us", description: "Visit Kivana Care at Superior Centre, GM4, Nairobi, or get in touch." };
export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const s = await getSettings();
  const email = s.contact.email ?? s.store.email;
  const phone = s.contact.phone ?? s.store.phone;
  const wa = s.contact.whatsapp ?? s.social.whatsapp;
  const Item = ({ icon: I, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
    <div className="flex gap-4"><I className="mt-1 h-5 w-5 shrink-0 text-clay" aria-hidden /><div><h2 className="font-serif text-2xl">{title}</h2><div className="mt-1 text-ink/85">{children}</div></div></div>
  );
  return (
    <div className="container-page py-16 lg:py-24">
      <p className="eyebrow">Get in touch</p>
      <h1 className="mt-2 text-5xl lg:text-6xl">Contact us</h1>
      <div className="mt-14 grid gap-10 md:grid-cols-2">
        <Item icon={MapPin} title="Visit our store"><p>{s.store.address}</p>{s.contact.mapUrl && <a href={s.contact.mapUrl} target="_blank" rel="noopener noreferrer" className="link-underline mt-2 inline-block text-sm">Open in maps</a>}</Item>
        <Item icon={Clock} title="Opening hours">{s.store.openingHours.map((h) => <p key={h.days}>{h.days}: {h.hours}</p>)}</Item>
        {email && <Item icon={Mail} title="Email"><a href={`mailto:${email}`} className="link-underline">{email}</a></Item>}
        {phone && <Item icon={Phone} title="Phone"><a href={`tel:${phone}`} className="link-underline">{phone}</a></Item>}
        {wa && <Item icon={MessageCircle} title="WhatsApp"><a href={wa.startsWith("http") ? wa : `https://wa.me/${wa.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="link-underline">Message us</a></Item>}
        {s.social.instagram && <Item icon={Instagram} title="Instagram"><a href={s.social.instagram} target="_blank" rel="noopener noreferrer" className="link-underline">@{s.instagram.handle}</a></Item>}
      </div>
    </div>
  );
}
