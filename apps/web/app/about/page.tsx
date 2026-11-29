import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { serverApi } from "@/lib/api";
import { buttonClass } from "@/components/ui/button-styles";

export const metadata: Metadata = { title: "About Kivana", description: "Kivana Care is a Kenyan skincare and body-care brand founded by Chebet Ronoh." };
export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const [s, extra] = await Promise.all([getSettings(), serverApi<{ body?: string } | null>("/content/page/about")]);
  return (
    <>
      <section className="bg-surface"><div className="container-page py-20 lg:py-28">
        <p className="eyebrow">About us</p>
        <h1 className="mt-3 max-w-3xl text-5xl leading-tight lg:text-7xl">{s.brand_story.heading}</h1>
      </div></section>
      <section className="container-page grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr] lg:py-24">
        <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-gradient-to-br from-blush/70 via-surface to-lilac/30"><Image src="/images/instagram/founder-01.jpg" alt="Chebet Ronoh, founder of Kivana Care" fill sizes="(max-width:1024px) 100vw, 45vw" className="object-cover" /></div>
        <div className="prose-kv max-w-xl self-center">
          <p className="text-lg">{s.brand_story.body}</p>
          <p>Kivana Care is built around hydration, nourishment and softness: body care made in Kenya to help combat dry, ashy skin and leave it feeling soft and looking healthy.</p>
          {extra?.data?.body && <p className="whitespace-pre-line">{extra.data.body}</p>}
          <p className="text-sm text-muted">Founded by {s.brand_story.founder}, content creator and media personality.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/shop" className={buttonClass({})}>Shop the range</Link><Link href="/contact" className={buttonClass({ variant: "outline" })}>Visit us</Link></div>
        </div>
      </section>
    </>
  );
}
