import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import type { PublicSettings } from "@/types";
import { LEGAL_UPDATED, type LegalDoc } from "@/lib/legal";
import { Reveal } from "@/components/home/reveal";
import { Toc } from "./toc";
import { ReadingProgress } from "./progress";

/** Phia-style legal page: mono eyebrow, huge light serif title, long-form text; plus a plain-language summary, contents rail and Kenyan contact card. */
export function LegalPage({ doc, s, other }: { doc: LegalDoc; s: PublicSettings; other: { href: string; label: string } }) {
  const email = s.contact.email ?? s.store.email;
  const phone = s.contact.phone ?? s.store.phone;
  const [a, b, c] = doc.title;
  return (
    <>
      <ReadingProgress />
      <header className="relative -mt-[69px] overflow-hidden bg-ivory pb-16 pt-[69px] text-center lg:pb-24">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(185,162,230,0.35),transparent_60%),radial-gradient(ellipse_at_85%_30%,rgba(228,96,143,0.12),transparent_50%)]" />
        <div className="container-page relative pt-20 lg:pt-32">
          <p className="animate-fade-up font-mono text-[14px] uppercase tracking-[0.1em] text-muted">{doc.eyebrow}</p>
          <h1 className="mx-auto mt-6 max-w-5xl text-[52px] font-light leading-[0.95] tracking-[-0.03em] md:text-[96px] lg:text-[128px]">
            {[a, b, c].map((w, i) => (
              <span key={i} className="inline-block overflow-hidden pb-[0.1em] align-bottom">
                <span className="inline-block animate-word-up" style={{ animationDelay: `${i * 120}ms` }}>{i === 1 ? <em>{w}</em> : w}{i < 2 ? " " : ""}</span>
              </span>
            ))}
          </h1>
          <p className="mx-auto mt-8 max-w-2xl animate-fade-up font-sans text-[17px] leading-[28px] text-muted [animation-delay:450ms]">{doc.intro}</p>
          <p className="mt-6 animate-fade-up font-sans text-[14px] [animation-delay:550ms]"><strong className="font-semibold">Last updated:</strong> {LEGAL_UPDATED}</p>
        </div>
      </header>

      <div className="container-page pb-24">
        <Reveal>
          <section aria-labelledby="short" className="mx-auto -mt-4 max-w-[1100px] rounded-[24px] bg-surface p-6 md:p-10">
            <h2 id="short" className="font-serif text-[28px] font-light md:text-[36px]">The short <em>version</em></h2>
            <p className="mt-1 text-[14px] text-muted">A quick summary. The full wording below is what counts.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {doc.short.map((x, i) => (
                <div key={x.title} className="rounded-[12px] bg-white p-5 shadow-shallow">
                  <span className="font-mono text-[12px] text-brand">0{i + 1}</span>
                  <p className="mt-1 text-[16px] font-medium">{x.title}</p>
                  <p className="mt-1 text-[14px] leading-[22px] text-muted">{x.body}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        <div className="mx-auto mt-16 grid max-w-[1100px] gap-12 lg:grid-cols-[240px_1fr] lg:gap-16">
          <Toc items={doc.sections.map(({ id, title }) => ({ id, title }))} />
          <article className="min-w-0">
            {doc.sections.map((sec, i) => (
              <Reveal key={sec.id}>
                <section id={sec.id} className="scroll-mt-28 border-t border-line py-9 first:border-t-0 first:pt-0">
                  <h2 className="font-serif text-[28px] font-light leading-tight md:text-[34px]"><span className="mr-3 align-middle font-mono text-[14px] text-brand">{String(i + 1).padStart(2, "0")}</span>{sec.title}</h2>
                  <div className="mt-4 space-y-4 text-[16px] leading-[28px] text-ink/85">
                    {sec.paragraphs?.map((p, k) => <p key={k}>{p}</p>)}
                    {sec.bullets && <ul className="space-y-2.5 pl-1">{sec.bullets.map((bl, k) => <li key={k} className="flex gap-3"><span aria-hidden className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /><span>{bl}</span></li>)}</ul>}
                    {sec.after?.map((p, k) => <p key={k}>{p}</p>)}
                  </div>
                </section>
              </Reveal>
            ))}

            <Reveal>
              <section id="contact" className="scroll-mt-28 rounded-[24px] bg-night p-7 text-white md:p-10">
                <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-white/60">Contact us</p>
                <h2 className="mt-2 font-serif text-[30px] font-light md:text-[40px]">Questions? <em>Talk to a person.</em></h2>
                <ul className="mt-6 space-y-3 text-[15px]">
                  <li className="flex gap-3"><MapPin className="mt-1 h-4 w-4 shrink-0 text-lilac" /><span>Kivana Care, {s.store.address}<br />{s.store.openingHours.map((h) => `${h.days}: ${h.hours}`).join(" · ")}</span></li>
                  {email && <li className="flex gap-3"><Mail className="mt-1 h-4 w-4 shrink-0 text-lilac" /><a href={`mailto:${email}`} className="underline underline-offset-4">{email}</a></li>}
                  {phone && <li className="flex gap-3"><Phone className="mt-1 h-4 w-4 shrink-0 text-lilac" /><a href={`tel:${phone}`} className="underline underline-offset-4">{phone}</a></li>}
                </ul>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link href="/contact" className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[14px] font-medium text-night transition-opacity hover:opacity-85">Contact page</Link>
                  <Link href={other.href} className="inline-flex h-11 items-center rounded-full border border-white/50 px-6 text-[14px] font-medium transition-colors hover:bg-white/10">{other.label}</Link>
                </div>
              </section>
            </Reveal>
          </article>
        </div>
      </div>
    </>
  );
}
