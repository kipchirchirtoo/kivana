"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Ingredient } from "@/types";
import { Badge, Button, ConfirmDialog, Dialog, DialogContent, Field, Input, Skeleton, Textarea } from "@/components/ui/primitives";
import { Card, Toggle } from "@/components/admin/ui";
import { useAdminSettings } from "@/hooks/use-admin-settings";

/* ---------- homepage sections (hero) + announcement ---------- */
function useSection<T extends Record<string, any>>(key: string, fallback: T) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "sections"], queryFn: async () => (await api<{ key: string; content: any }[]>("/admin/content/sections")).data });
  const save = useMutation({
    mutationFn: (content: T) => api(`/admin/content/sections/${key}`, { method: "PUT", json: { content, isActive: true, sortOrder: 0 } }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["admin", "sections"] }); }, onError: (e: Error) => toast.error(e.message),
  });
  return { value: { ...fallback, ...(q.data?.find((s) => s.key === key)?.content ?? {}) } as T, loading: q.isLoading, save };
}

export function HomepageEditor() {
  const hero = useSection("hero", { eyebrow: "", headline: "", body: "", imageUrl: "", primaryCta: { label: "Shop Now", href: "/shop" }, secondaryCta: { label: "Discover Kivana", href: "/about" } });
  const { data: settings, save: saveSettings } = useAdminSettings();
  const [h, setH] = useState<any>(null);
  const [a, setA] = useState<{ enabled: boolean; text: string } | null>(null);
  useEffect(() => { if (!hero.loading && !h) setH(hero.value); }, [hero.loading, hero.value, h]);
  useEffect(() => { if (settings && !a) setA({ enabled: settings.announcement.enabled, text: (settings.announcement.messages as string[]).join("\n") }); }, [settings, a]);
  if (!h || !a) return <Skeleton className="h-80" />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="text-2xl">Hero</h2>
        <Field label="Small heading"><Input value={h.eyebrow} onChange={(e) => setH({ ...h, eyebrow: e.target.value })} /></Field>
        <Field label="Headline"><Input value={h.headline} onChange={(e) => setH({ ...h, headline: e.target.value })} /></Field>
        <Field label="Supporting text"><Textarea rows={3} value={h.body} onChange={(e) => setH({ ...h, body: e.target.value })} /></Field>
        <Field label="Background image URL" hint="Upload an image in a product first, or use any https image URL."><Input type="url" value={h.imageUrl ?? ""} onChange={(e) => setH({ ...h, imageUrl: e.target.value || null })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Primary button"><Input value={h.primaryCta.label} onChange={(e) => setH({ ...h, primaryCta: { ...h.primaryCta, label: e.target.value } })} /></Field><Field label="Links to"><Input value={h.primaryCta.href} onChange={(e) => setH({ ...h, primaryCta: { ...h.primaryCta, href: e.target.value } })} /></Field>
          <Field label="Secondary button"><Input value={h.secondaryCta.label} onChange={(e) => setH({ ...h, secondaryCta: { ...h.secondaryCta, label: e.target.value } })} /></Field><Field label="Links to"><Input value={h.secondaryCta.href} onChange={(e) => setH({ ...h, secondaryCta: { ...h.secondaryCta, href: e.target.value } })} /></Field></div>
        <Button loading={hero.save.isPending} onClick={() => hero.save.mutate(h)}>Save hero</Button>
      </Card>
      <Card className="space-y-4">
        <h2 className="text-2xl">Announcement bar</h2>
        <Toggle checked={a.enabled} onChange={(v) => setA({ ...a, enabled: v })} label="Show announcement bar" />
        <Field label="Messages" hint="One per line. Multiple lines rotate."><Textarea rows={4} value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} /></Field>
        <Button loading={saveSettings.isPending} onClick={() => saveSettings.mutate({ announcement: { enabled: a.enabled, messages: a.text.split("\n").map((s) => s.trim()).filter(Boolean) } })}>Save announcement</Button>
        <p className="text-xs text-muted">Featured products and bestsellers are controlled per product (the “Featured” switch) and by real sales. Collections come from your categories.</p>
      </Card>
    </div>
  );
}

/* ---------- brand story + about page ---------- */
export function BrandEditor() {
  const { data, save } = useAdminSettings();
  const about = useSection("about", { body: "" });
  const [b, setB] = useState<any>(null);
  const [extra, setExtra] = useState<string | null>(null);
  useEffect(() => { if (data && !b) setB({ ...data.brand_story }); }, [data, b]);
  useEffect(() => { if (!about.loading && extra === null) setExtra(about.value.body); }, [about.loading, about.value, extra]);
  if (!b || extra === null) return <Skeleton className="h-64" />;
  return (
    <Card className="max-w-2xl space-y-4">
      <Field label="Heading"><Input value={b.heading} onChange={(e) => setB({ ...b, heading: e.target.value })} /></Field>
      <Field label="Story (shown on the homepage and About page)"><Textarea rows={5} value={b.body} onChange={(e) => setB({ ...b, body: e.target.value })} /></Field>
      <Field label="Founder"><Input value={b.founder} onChange={(e) => setB({ ...b, founder: e.target.value })} /></Field>
      <Field label="Extra About-page text (optional)"><Textarea rows={5} value={extra} onChange={(e) => setExtra(e.target.value)} /></Field>
      <Button loading={save.isPending || about.save.isPending} onClick={() => { save.mutate({ brand_story: b }); about.save.mutate({ body: extra }); }}>Save</Button>
    </Card>
  );
}

/* ---------- contact / social / footer / instagram ---------- */
export function ContactEditor() {
  const { data, save } = useAdminSettings();
  const [s, setS] = useState<any>(null);
  useEffect(() => { if (data && !s) setS(structuredClone({ contact: data.contact, social: data.social, footer: data.footer, instagram: data.instagram })); }, [data, s]);
  if (!s) return <Skeleton className="h-64" />;
  const up = (k: string, p: Record<string, unknown>) => setS({ ...s, [k]: { ...s[k], ...p } });
  const val = (o: any, k: string) => o[k] ?? "";
  const nul = (v: string) => v || null;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="text-2xl">Contact</h2>
        <Field label="Email"><Input type="email" value={val(s.contact, "email")} onChange={(e) => up("contact", { email: nul(e.target.value) })} /></Field>
        <Field label="Phone"><Input value={val(s.contact, "phone")} onChange={(e) => up("contact", { phone: nul(e.target.value) })} /></Field>
        <Field label="WhatsApp number or link"><Input value={val(s.contact, "whatsapp")} onChange={(e) => up("contact", { whatsapp: nul(e.target.value) })} /></Field>
        <Field label="Map link"><Input type="url" value={val(s.contact, "mapUrl")} onChange={(e) => up("contact", { mapUrl: nul(e.target.value) })} /></Field>
        <h2 className="pt-2 text-2xl">Footer</h2>
        <Field label="Footer blurb"><Textarea rows={3} value={s.footer.blurb} onChange={(e) => up("footer", { blurb: e.target.value })} /></Field>
      </Card>
      <Card className="space-y-4">
        <h2 className="text-2xl">Social links</h2>
        {(["instagram", "tiktok", "facebook"] as const).map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1) + " URL"}><Input type="url" value={val(s.social, k)} onChange={(e) => up("social", { [k]: nul(e.target.value) })} /></Field>)}
        <h2 className="pt-2 text-2xl">Instagram gallery</h2>
        <Field label="Handle"><Input value={s.instagram.handle} onChange={(e) => up("instagram", { handle: e.target.value.replace(/^@/, "") })} /></Field>
        <Field label="Image URLs" hint="One per line (up to 6). Leave empty to show a follow button instead."><Textarea rows={4} value={(s.instagram.images as { url: string }[]).map((i) => i.url).join("\n")} onChange={(e) => up("instagram", { images: e.target.value.split("\n").map((u) => u.trim()).filter(Boolean).map((url) => ({ url })) })} /></Field>
      </Card>
      <div><Button loading={save.isPending} onClick={() => save.mutate(s)}>Save</Button></div>
    </div>
  );
}

/* ---------- testimonials ---------- */
interface T { id: string; authorName: string; body: string; rating: number | null; isVerifiedPurchase: boolean; isPublished: boolean; sortOrder: number }
export function TestimonialEditor() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "testimonials"], queryFn: async () => (await api<T[]>("/admin/testimonials")).data });
  const [d, setD] = useState<(Partial<T> & { authorName: string; body: string }) | null>(null);
  const [del, setDel] = useState<T | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "testimonials"] });
  const save = useMutation({
    mutationFn: () => { const { id, ...b } = d!; const body = { authorName: b.authorName, body: b.body, rating: b.rating ?? null, isVerifiedPurchase: !!b.isVerifiedPurchase, isPublished: !!b.isPublished, sortOrder: b.sortOrder ?? 0 }; return id ? api(`/admin/testimonials/${id}`, { method: "PATCH", json: body }) : api("/admin/testimonials", { method: "POST", json: body }); },
    onSuccess: () => { toast.success("Saved"); setD(null); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/testimonials/${id}`, { method: "DELETE" }), onSuccess: () => { setDel(null); refresh(); } });
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><p className="max-w-xl text-sm text-muted">Only add testimonials from real customers who agreed to be quoted. Nothing is shown on the homepage until published.</p><Button size="sm" onClick={() => setD({ authorName: "", body: "", rating: 5, isPublished: false })}>Add testimonial</Button></div>
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((t) => (
          <Card key={t.id}><p className="font-serif text-xl">“{t.body}”</p><p className="mt-2 text-sm text-muted">{t.authorName} {t.isVerifiedPurchase && <Badge tone="green">Verified</Badge>} {t.isPublished ? <Badge tone="blue">Published</Badge> : <Badge>Draft</Badge>}</p>
            <div className="mt-3 flex gap-4 text-sm"><button className="link-underline" onClick={() => setD(t)}>Edit</button><button className="link-underline text-red-800" onClick={() => setDel(t)}>Delete</button></div></Card>
        ))}
        {data?.length === 0 && <p className="text-sm text-muted">No testimonials yet.</p>}
      </div>
      <Dialog open={!!d} onOpenChange={(o) => !o && setD(null)}><DialogContent title={d?.id ? "Edit testimonial" : "New testimonial"}>
        {d && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Customer name"><Input required value={d.authorName} onChange={(e) => setD({ ...d, authorName: e.target.value })} /></Field>
          <Field label="Quote"><Textarea required rows={4} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></Field>
          <Field label="Rating (1-5)"><Input type="number" min={1} max={5} value={d.rating ?? ""} onChange={(e) => setD({ ...d, rating: e.target.value ? Number(e.target.value) : null })} /></Field>
          <Toggle checked={!!d.isVerifiedPurchase} onChange={(v) => setD({ ...d, isVerifiedPurchase: v })} label="Verified purchase (only if you've checked)" />
          <Toggle checked={!!d.isPublished} onChange={(v) => setD({ ...d, isPublished: v })} label="Published on homepage" />
          <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setD(null)}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div></form>}
      </DialogContent></Dialog>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Delete testimonial?" description="This can't be undone." confirmLabel="Delete" danger onConfirm={() => del && remove.mutate(del.id)} loading={remove.isPending} />
    </div>
  );
}

/* ---------- FAQs ---------- */
interface F { id: string; question: string; answer: string; sortOrder: number; isPublished: boolean }
export function FaqEditor() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "faqs"], queryFn: async () => (await api<F[]>("/admin/faqs")).data });
  const [d, setD] = useState<(Partial<F> & { question: string; answer: string }) | null>(null);
  const [del, setDel] = useState<F | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "faqs"] });
  const save = useMutation({
    mutationFn: () => { const { id, ...b } = d!; const body = { question: b.question, answer: b.answer, sortOrder: b.sortOrder ?? (data?.length ?? 0) + 1, isPublished: b.isPublished ?? true }; return id ? api(`/admin/faqs/${id}`, { method: "PATCH", json: body }) : api("/admin/faqs", { method: "POST", json: body }); },
    onSuccess: () => { toast.success("Saved"); setD(null); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/faqs/${id}`, { method: "DELETE" }), onSuccess: () => { setDel(null); refresh(); } });
  return (
    <div>
      <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => setD({ question: "", answer: "" })}>Add FAQ</Button></div>
      <div className="space-y-3">{data?.map((f) => (
        <Card key={f.id}><p className="font-serif text-xl">{f.question} {!f.isPublished && <Badge>Hidden</Badge>}</p><p className="mt-1 whitespace-pre-line text-sm text-muted">{f.answer}</p>
          <div className="mt-3 flex gap-4 text-sm"><button className="link-underline" onClick={() => setD(f)}>Edit</button><button className="link-underline text-red-800" onClick={() => setDel(f)}>Delete</button></div></Card>))}</div>
      <Dialog open={!!d} onOpenChange={(o) => !o && setD(null)}><DialogContent title={d?.id ? "Edit FAQ" : "New FAQ"}>
        {d && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Question"><Input required value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} /></Field>
          <Field label="Answer"><Textarea required rows={5} value={d.answer} onChange={(e) => setD({ ...d, answer: e.target.value })} /></Field>
          <Field label="Order"><Input type="number" value={d.sortOrder ?? ""} onChange={(e) => setD({ ...d, sortOrder: Number(e.target.value) })} /></Field>
          <Toggle checked={d.isPublished ?? true} onChange={(v) => setD({ ...d, isPublished: v })} label="Published" />
          <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setD(null)}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div></form>}
      </DialogContent></Dialog>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Delete FAQ?" description="This can't be undone." confirmLabel="Delete" danger onConfirm={() => del && remove.mutate(del.id)} loading={remove.isPending} />
    </div>
  );
}

/* ---------- ingredients ---------- */
export function IngredientEditor() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "ingredients"], queryFn: async () => (await api<Ingredient[]>("/admin/ingredients")).data });
  const [d, setD] = useState<(Partial<Ingredient> & { name: string }) | null>(null);
  const [del, setDel] = useState<Ingredient | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "ingredients"] });
  const save = useMutation({
    mutationFn: () => { const { id, ...b } = d!; const body = { name: b.name, description: b.description || null, imageUrl: b.imageUrl || null, isConfirmed: !!b.isConfirmed }; return id ? api(`/admin/ingredients/${id}`, { method: "PATCH", json: body }) : api("/admin/ingredients", { method: "POST", json: body }); },
    onSuccess: () => { toast.success("Saved"); setD(null); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/ingredients/${id}`, { method: "DELETE" }), onSuccess: () => { setDel(null); refresh(); } });
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><p className="max-w-xl text-sm text-muted">Only “confirmed” ingredients appear on the homepage. Link ingredients to individual products in the product editor once formulations are verified. Keep descriptions factual: no medical or dermatological claims.</p><Button size="sm" onClick={() => setD({ name: "", isConfirmed: false })}>Add ingredient</Button></div>
      <div className="grid gap-3 md:grid-cols-2">{data?.map((i) => (
        <Card key={i.id}><p className="font-serif text-xl">{i.name} {i.isConfirmed ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">Unconfirmed</Badge>}</p><p className="mt-1 text-sm text-muted">{i.description}</p>
          <div className="mt-3 flex gap-4 text-sm"><button className="link-underline" onClick={() => setD(i)}>Edit</button><button className="link-underline text-red-800" onClick={() => setDel(i)}>Delete</button></div></Card>))}</div>
      <Dialog open={!!d} onOpenChange={(o) => !o && setD(null)}><DialogContent title={d?.id ? "Edit ingredient" : "New ingredient"}>
        {d && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Name"><Input required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
          <Field label="Description"><Textarea rows={3} value={d.description ?? ""} onChange={(e) => setD({ ...d, description: e.target.value })} /></Field>
          <Toggle checked={!!d.isConfirmed} onChange={(v) => setD({ ...d, isConfirmed: v })} label="Confirmed by the Kivana team" />
          <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setD(null)}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div></form>}
      </DialogContent></Dialog>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`Delete ${del?.name}?`} description="It will also be unlinked from any products." confirmLabel="Delete" danger onConfirm={() => del && remove.mutate(del.id)} loading={remove.isPending} />
    </div>
  );
}

/* ---------- policies ---------- */
const POLICIES = [["policy_shipping", "Shipping & Delivery"], ["policy_returns", "Returns & Refunds"], ["policy_privacy", "Privacy"], ["policy_terms", "Terms & Conditions"]] as const;
function PolicyBox({ k, label }: { k: string; label: string }) {
  const sec = useSection(k, { title: label, body: "" });
  const [v, setV] = useState<{ title: string; body: string } | null>(null);
  useEffect(() => { if (!sec.loading && !v) setV(sec.value); }, [sec.loading, sec.value, v]);
  if (!v) return <Skeleton className="h-40" />;
  return (
    <Card className="space-y-3"><h2 className="text-2xl">{label}</h2>
      <Field label="Title"><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Content" hint="Leave empty to show the default holding text. You are responsible for the legal accuracy of what you publish."><Textarea rows={8} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} /></Field>
      <Button loading={sec.save.isPending} onClick={() => sec.save.mutate(v)}>Save</Button></Card>
  );
}
export function PolicyEditor() {
  return <div className="grid gap-6 lg:grid-cols-2">{POLICIES.map(([k, l]) => <PolicyBox key={k} k={k} label={l} />)}</div>;
}
