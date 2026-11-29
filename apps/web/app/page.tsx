import Image from "next/image";
import Link from "next/link";
import { Instagram, ShieldCheck } from "lucide-react";
import { serverApi } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import type { Category, Ingredient, Product } from "@/types";
import { ProductCard } from "@/components/product/product-card";
import { ScrollStage } from "@/components/home/scroll-stage";
import { Reveal } from "@/components/home/reveal";
import { HeroScroll } from "@/components/home/hero-scroll";
import { Parallax } from "@/components/home/parallax";
import { ImageReveal } from "@/components/home/image-reveal";
import { TextRail } from "@/components/home/text-rail";
import { PhotoReel } from "@/components/home/photo-reel";
import { buttonClass } from "@/components/ui/button-styles";
import { NewsletterForm } from "@/components/layout/newsletter-form";
import { formatKES } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface HomeContent {
  sections: { hero?: { eyebrow?: string; headline?: string; body?: string; imageUrl?: string | null; primaryCta?: { label: string; href: string }; secondaryCta?: { label: string; href: string } } };
  testimonials: { id: string; authorName: string; body: string; rating: number | null; isVerifiedPurchase: boolean }[];
  ingredients: Ingredient[];
  categories: Category[];
}

/** Italicise one word of the headline, as phia.com does ("Never *Overpay* Again"). */
function Headline({ text, animate = false }: { text: string; animate?: boolean }) {
  const words = text.split(" ");
  if (words.length < 3 && !animate) return <>{text}</>;
  return <>{words.map((w, k) => {
    const inner = k === 1 && words.length >= 3 ? <em>{w}</em> : w;
    return animate
      ? <span key={k}><span className="inline-block overflow-hidden pb-[0.12em] align-bottom"><span className="inline-block animate-word-up" style={{ animationDelay: `${k * 110}ms` }}>{inner}</span></span>{k < words.length - 1 ? " " : ""}</span>
      : <span key={k}>{inner}{k < words.length - 1 ? " " : ""}</span>;
  })}</>;
}

const IG = "/images/instagram/";
const CATEGORY_PHOTOS: Record<string, string> = {
  "body-butters": IG + "launch-06.jpg", "body-scrubs": IG + "founder-02.jpg", cleansers: IG + "founder-03.jpg", "lotions-oils": IG + "range-01.jpg",
};
const CATEGORY_CYCLE = [IG + "launch-06.jpg", IG + "founder-04.jpg", IG + "founder-05.jpg", IG + "range-02.jpg"];
/** Product names are taken from the labels visible in Kivana's own Instagram photos; no prices are shown. */
const RANGE_PREVIEW = [
  { name: "Caramel Coffee Scrub", img: IG + "founder-02.jpg" },
  { name: "Kojic & Black Soap", img: IG + "founder-03.jpg" },
  { name: "Candy Scrub", img: IG + "founder-04.jpg" },
  { name: "Brightening Cream", img: IG + "founder-05.jpg" },
  { name: "Peonies Shea Butter", img: IG + "founder-06.jpg" },
];

export default async function HomePage() {
  const [home, best, settings] = await Promise.all([
    serverApi<HomeContent>("/content/home"),
    serverApi<Product[]>("/products?sort=popular&pageSize=4"),
    getSettings(),
  ]);
  const c = home?.data;
  const hero = c?.sections.hero ?? {};
  const bestsellers = best?.data ?? [];
  const story = settings.brand_story;
  const ticker = c?.categories.map((x) => x.name) ?? ["Body Butters", "Body Scrubs", "Cleansers", "Lotions & Oils"];
  const floaters = bestsellers.slice(0, 3);

  return (
    <>
      {/* HERO: centred light serif headline, then a tall brand photograph with the category strip over its foot */}
      <section aria-label="Welcome" className="relative -mt-[69px] flex flex-col items-center overflow-hidden bg-ivory pt-[69px] text-cocoa">
        <HeroScroll
          text={
            <div className="container-page relative z-10 flex flex-col items-center pt-12 text-center lg:pt-20">
              <h1 className="max-w-4xl text-[56px] font-light leading-[0.96] md:text-[64px] md:leading-[70.7px] lg:text-[88px] lg:leading-[0.98]"><Headline text={hero.headline ?? "Your Skin Deserves This."} animate /></h1>
              <p className="mt-4 max-w-xl animate-fade-up font-sans text-[16px] leading-[26.56px] tracking-[0.16px] text-muted [animation-delay:500ms]">{hero.body ?? "Hydrating, nourishing body care made in Kenya."}</p>
              <div className="mt-8 flex animate-fade-up flex-wrap justify-center gap-2 [animation-delay:650ms]">
                <Link href={hero.primaryCta?.href ?? "/shop"} className={buttonClass({ size: "lg" })}>{hero.primaryCta?.label ?? "Shop Now"}</Link>
                <Link href={hero.secondaryCta?.href ?? "/about"} className={buttonClass({ size: "lg", variant: "outline" })}>{hero.secondaryCta?.label ?? "Discover Kivana"}</Link>
              </div>
            </div>
          }
          media={
            <div className="relative mx-auto mt-14 w-[min(94vw,680px)] animate-scale-in [animation-delay:500ms]">
              <Parallax shift={90} className="pointer-events-none absolute -left-[22%] top-[8%] z-10 hidden w-[170px] lg:block"><ImageReveal src={IG + "launch-05.jpg"} alt="" sizes="170px" delay={900} className="aspect-[3/4] shadow-float" /></Parallax>
              <Parallax shift={140} className="pointer-events-none absolute -right-[24%] top-[30%] z-10 hidden w-[190px] lg:block"><ImageReveal src={IG + "men-07.jpg"} alt="" sizes="190px" delay={1100} className="aspect-[3/4] shadow-float" /></Parallax>
              <Parallax shift={60} className="pointer-events-none absolute -left-[14%] bottom-[14%] z-10 hidden w-[140px] lg:block"><ImageReveal src={IG + "range-01.jpg"} alt="" sizes="140px" delay={1300} className="aspect-[3/4] shadow-float" /></Parallax>
              <div className="relative aspect-[4/5] w-full [mask-image:radial-gradient(ellipse_62%_58%_at_50%_44%,#000_58%,transparent_100%)]">
                <Image src={hero.imageUrl ?? "/images/instagram/launch-01.jpg"} alt="Kivana Care body butters" fill priority sizes="(max-width:768px) 94vw, 680px" className="object-cover object-top mix-blend-multiply" />
              </div>
              <div className="absolute inset-x-0 bottom-10 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_15%,#000_85%,transparent)]" aria-hidden>
                <div className="flex w-max animate-ticker items-center motion-reduce:animate-none">
                  {[...ticker, ...ticker, ...ticker, ...ticker].map((t, i) => <span key={i} className="shrink-0 pr-10 font-serif text-[22px] font-light italic text-cocoa/70">{t}</span>)}
                </div>
              </div>
            </div>
          }
        />
      </section>

      {/* PINNED SCROLL SCENE: page dims, framed photo rises, product card pops */}
      <ScrollStage
        image="/images/instagram/founder-01.jpg"
        imageAlt="Chebet Ronoh holding a Kivana jar"
        heading={story.heading}
        body="Hydrating, nourishing body care, made in Kenya and designed for soft, healthy-looking skin."
        cta={{ label: "Shop the range", href: "/shop" }}
        card={floaters[0]
          ? { eyebrow: "Bestseller", title: floaters[0].name, meta: formatKES(floaters[0].priceMin) }
          : { eyebrow: "Kivana Care", title: "Made in Kenya", meta: null }}
      />

      {/* COLLECTIONS */}
      {c && c.categories.length > 0 && (
        <section className="section bg-white" aria-labelledby="collections">
          <Reveal className="container-page">
            <div className="mx-auto max-w-2xl text-center"><p className="eyebrow">Collections</p><h2 id="collections" className="display-lg mt-3">Shop by <em>category</em></h2></div>
            <div className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {c.categories.map((cat, i) => (
                <Link key={cat.id} href={`/shop?category=${cat.slug}`} className="group relative block aspect-[3/4] overflow-hidden rounded-[24px] bg-surface shadow-shallow">
                  {(cat.imageUrl ?? CATEGORY_PHOTOS[cat.slug] ?? CATEGORY_CYCLE[i % CATEGORY_CYCLE.length])
                    ? <Image src={(cat.imageUrl ?? CATEGORY_PHOTOS[cat.slug] ?? CATEGORY_CYCLE[i % CATEGORY_CYCLE.length])!} alt="" fill sizes="(max-width:1024px) 50vw, 25vw" className="object-cover transition duration-700 ease-phia group-hover:scale-105" />
                    : <div className={`absolute inset-0 transition duration-700 ease-phia group-hover:scale-105 ${["bg-gradient-to-br from-lilac/60 to-blush", "bg-gradient-to-br from-rose/30 to-gold/25", "bg-gradient-to-br from-gold/40 to-ivory", "bg-gradient-to-br from-teal/35 to-blush"][i % 4]}`} />}
                  <div className="absolute inset-0 bg-gradient-to-t from-white/90 via-white/10 to-transparent" aria-hidden /><div className="absolute inset-x-0 bottom-0 p-5 lg:p-6"><h3 className="text-[28px] leading-none lg:text-[34px]">{cat.name}</h3><span className="mt-2 inline-block font-sans text-[12px] font-medium tracking-[0.24px] text-cocoa underline underline-offset-4">Shop now</span></div>
                </Link>
              ))}
            </div>
          </Reveal>
        </section>
      )}

      {/* BESTSELLERS */}
      <section className="section" aria-labelledby="best">
        <Reveal className="container-page">
          <div className="mb-12 flex items-end justify-between gap-4">
            <div><p className="eyebrow">Most loved</p><h2 id="best" className="display-lg mt-3">Best<em>sellers</em></h2></div>
            <Link href="/shop" className={buttonClass({ variant: "outline", className: "hidden sm:inline-flex" })}>See all</Link>
          </div>
          {bestsellers.length > 0
            ? <div className="grid grid-cols-2 gap-x-3 gap-y-10 lg:grid-cols-4 lg:gap-x-4">{bestsellers.map((p, i) => <Reveal key={p.id} delay={i * 110}><ProductCard product={p} priority={i < 2} /></Reveal>)}</div>
            : <p className="py-10 text-center text-muted">Our products are on their way. Please check back soon.</p>}
        </Reveal>
      </section>

      {/* THE RANGE: sticky copy on the left, photographs unveiling on the right */}
      <section className="section bg-white" aria-labelledby="range">
        <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div className="lg:sticky lg:top-32 lg:h-fit lg:self-start">
            <Reveal>
              <p className="eyebrow">From the range</p>
              <h2 id="range" className="display-lg mt-3">Made to <em>melt</em> into skin</h2>
              <p className="mt-5 max-w-md font-sans text-[16px] leading-[26px] text-muted">Whipped butters, scrubs, soaps and creams, made in Kenya for dry, ashy skin that deserves better.</p>
              <Link href="/shop" className={buttonClass({ size: "lg", className: "mt-8" })}>Shop the range</Link>
            </Reveal>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:gap-4">
            {RANGE_PREVIEW.map((r, i) => (
              <div key={r.name} className={i % 2 ? "mt-10 lg:mt-20" : ""}>
                <ImageReveal src={r.img} alt={r.name} sizes="(max-width:1024px) 50vw, 28vw" className="aspect-[3/4]" delay={(i % 2) * 120} />
                <p className="mt-3 font-serif text-[22px] font-light leading-tight">{r.name}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <TextRail words={["Soft skin", "Made in Kenya", "Hydrate", "Nourish", "Glow"]} />

      {/* FOR HIM: layered photographs at different scroll speeds */}
      <section className="section overflow-x-clip" aria-labelledby="men">
        <div className="container-page">
          <Reveal className="mx-auto max-w-2xl text-center"><p className="eyebrow">Kivana for men</p><h2 id="men" className="display-lg mt-3">Body butter, <em>just as</em> soft</h2></Reveal>
          <div className="mt-14 grid items-start gap-3 md:grid-cols-3 lg:gap-5">
            <Parallax shift={50}><ImageReveal src={IG + "men-04.jpg"} alt="Kivana body butter for men" sizes="(max-width:768px) 100vw, 33vw" className="aspect-[4/5]" /></Parallax>
            <Parallax shift={110} className="md:mt-24"><ImageReveal src={IG + "men-05.jpg"} alt="Blue whipped body butter" sizes="(max-width:768px) 100vw, 33vw" className="aspect-[4/5]" delay={150} /></Parallax>
            <Parallax shift={30}><ImageReveal src={IG + "men-08.jpg"} alt="Body butter for men jars" sizes="(max-width:768px) 100vw, 33vw" className="aspect-[4/5]" delay={300} /></Parallax>
          </div>
        </div>
      </section>

      {/* BRAND STORY: dark feature band */}
      <section className="w-full bg-night py-20 text-white md:py-32" aria-labelledby="story">
        <Reveal className="container-page grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-gradient-to-br from-brand/70 via-brand-deep/40 to-night">
            <Parallax shift={40} scale={0.12} className="absolute inset-0"><div className="relative h-[110%] w-full -translate-y-[5%]"><Image src="/images/brand-founder.jpg" alt="Chebet Ronoh, founder of Kivana Care, holding a Kivana jar" fill sizes="(max-width:1024px) 100vw, 50vw" className="object-cover" /></div></Parallax>
          </div>
          <div>
            <p className="font-sans text-[12px] font-medium tracking-[0.24px] text-white/60">Our story</p>
            <h2 id="story" className="display-lg mt-3 !text-white">{story.heading}</h2>
            <p className="mt-6 max-w-lg font-sans text-[16px] leading-[26px] text-white/90">{story.body}</p>
            <p className="mt-4 font-sans text-[14px] text-white/60">Founded by {story.founder}</p>
            <Link href="/about" className={buttonClass({ variant: "outline", size: "lg", className: "mt-8 border-white/60 text-white hover:border-white hover:bg-white/10" })}>Discover Kivana</Link>
          </div>
        </Reveal>
      </section>

      {/* INGREDIENTS */}
      {c && c.ingredients.length > 0 && (
        <section className="section bg-white" aria-labelledby="ing">
          <Reveal className="container-page">
            <div className="max-w-2xl"><p className="eyebrow">Ingredients we love</p><h2 id="ing" className="display-lg mt-3">Nourishing, <em>thoughtfully</em> chosen</h2>
              <p className="mt-4 text-muted">Ingredients associated with the Kivana range. See each product page for what it contains.</p></div>
            <dl className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {c.ingredients.map((i) => (
                <div key={i.id} className="rounded-[12px] bg-ivory p-6 transition-shadow duration-300 hover:shadow-shallow"><dt className="font-serif text-[24px] font-light text-cocoa">{i.name}</dt><dd className="mt-2 text-[13px] leading-[20px] text-muted">{i.description}</dd></div>
              ))}
            </dl>
          </Reveal>
        </section>
      )}

      {/* TESTIMONIALS: admin-published only */}
      {c && c.testimonials.length > 0 && (
        <section className="section" aria-labelledby="love">
          <Reveal className="container-page">
            <h2 id="love" className="display-md text-center">Loved by our <em>customers</em></h2>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {c.testimonials.slice(0, 3).map((t) => (
                <figure key={t.id} className="rounded-[12px] bg-white p-7 shadow-shallow">
                  {t.rating && <p aria-label={`${t.rating} out of 5`} className="text-brand">{"★".repeat(t.rating)}</p>}
                  <blockquote className="mt-3 font-serif text-[22px] font-light leading-[1.2]">“{t.body}”</blockquote>
                  <figcaption className="mt-5 flex flex-wrap items-center gap-2 font-sans text-[12px] font-medium text-muted">{t.authorName}{t.isVerifiedPurchase && <span className="inline-flex items-center gap-1 text-brand"><ShieldCheck className="h-3.5 w-3.5" />Verified purchase</span>}</figcaption>
                </figure>
              ))}
            </div>
          </Reveal>
        </section>
      )}

      {/* INSTAGRAM */}
      <section className="section overflow-x-clip bg-white" aria-labelledby="ig">
        <Reveal className="container-page text-center">
          <p className="eyebrow">Follow along</p>
          <h2 id="ig" className="display-md mt-3"><a href={settings.social.instagram ?? "https://www.instagram.com/kivanacare"} target="_blank" rel="noopener noreferrer" className="transition-opacity hover:opacity-60">@{settings.instagram.handle}</a></h2>
          {settings.instagram.images.length > 0 ? (
            <PhotoReel items={settings.instagram.images.map((im) => ({ url: im.url, link: im.link ?? settings.social.instagram ?? undefined }))} />
          ) : (
            <a href={settings.social.instagram ?? "https://www.instagram.com/kivanacare"} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "lg", className: "mt-8" })}><Instagram className="h-4 w-4" />Follow us on Instagram</a>
          )}
        </Reveal>
      </section>

      {/* NEWSLETTER */}
      <section className="section">
        <Reveal className="container-page">
          <div className="flex flex-col items-center rounded-[24px] bg-gradient-to-br from-lilac/40 via-blush to-rose/20 px-6 py-16 text-center md:py-20">
            <h2 className="display-md">Join the <em>Kivana</em> list</h2>
            <p className="mt-3 max-w-md text-muted">Be the first to hear about new products and offers.</p>
            <div className="mt-8 flex w-full justify-center"><NewsletterForm /></div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
