"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KENYA_COUNTIES } from "@kivana/shared";
import { api } from "@/lib/api";
import type { Address } from "@/types";
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, Select, Skeleton } from "@/components/ui/primitives";

const blank = { label: "", fullName: "", phone: "", county: "Nairobi", town: "", estate: "", street: "", postalCode: "", instructions: "", isDefault: false };

export default function AddressesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["addresses"], queryFn: async () => (await api<Address[]>("/customers/me/addresses")).data });
  const [editing, setEditing] = useState<(typeof blank & { id?: string }) | null>(null);
  const [del, setDel] = useState<Address | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["addresses"] });
  const save = useMutation({
    mutationFn: () => {
      const { id, ...b } = editing!;
      const json = { ...b, country: "KE", label: b.label || undefined, estate: b.estate || null, street: b.street || null, postalCode: b.postalCode || null, instructions: b.instructions || null };
      return id ? api(`/customers/me/addresses/${id}`, { method: "PATCH", json }) : api("/customers/me/addresses", { method: "POST", json });
    },
    onSuccess: () => { toast.success("Address saved"); setEditing(null); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/customers/me/addresses/${id}`, { method: "DELETE" }), onSuccess: () => { setDel(null); toast.success("Address removed"); refresh(); } });
  const set = (k: keyof typeof blank, v: string | boolean) => setEditing((e) => (e ? { ...e, [k]: v } : e));

  if (isLoading) return <Skeleton className="h-40" />;
  return (
    <div>
      <div className="flex items-center justify-between"><h2 className="text-3xl">Saved addresses</h2>{!editing && <Button onClick={() => setEditing({ ...blank })}>Add address</Button>}</div>
      {editing && (
        <form className="mt-6 space-y-4 bg-surface p-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Label (Home, Work…)"><Input value={editing.label} onChange={(e) => set("label", e.target.value)} /></Field>
            <Field label="Recipient name"><Input required value={editing.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
            <Field label="Phone"><Input required type="tel" value={editing.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label="County"><Select value={editing.county} onChange={(e) => set("county", e.target.value)}>{KENYA_COUNTIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Town / city"><Input required value={editing.town} onChange={(e) => set("town", e.target.value)} /></Field>
            <Field label="Estate"><Input value={editing.estate} onChange={(e) => set("estate", e.target.value)} /></Field>
            <Field label="Street / building"><Input value={editing.street} onChange={(e) => set("street", e.target.value)} /></Field>
            <Field label="Delivery instructions"><Input value={editing.instructions} onChange={(e) => set("instructions", e.target.value)} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-cocoa" checked={editing.isDefault} onChange={(e) => set("isDefault", e.target.checked)} />Make this my default address</label>
          <div className="flex gap-3"><Button type="submit" loading={save.isPending}>Save address</Button><Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
        </form>
      )}
      {!data?.length && !editing ? <EmptyState title="No saved addresses" body="Save an address to speed up checkout." />
        : <ul className="mt-6 grid gap-4 sm:grid-cols-2">{data?.map((a) => (
          <li key={a.id} className="border border-line p-5 text-sm leading-relaxed">
            <p className="flex items-center gap-2 font-medium text-cocoa">{a.label || a.town}{a.isDefault && <Badge tone="dark">Default</Badge>}</p>
            <p className="mt-2">{a.fullName}<br />{a.street} {a.estate}<br />{a.town}, {a.county}<br />{a.phone}</p>
            <div className="mt-4 flex gap-4"><button className="link-underline" onClick={() => setEditing({ id: a.id, label: a.label ?? "", fullName: a.fullName, phone: a.phone, county: a.county ?? "Nairobi", town: a.town, estate: a.estate ?? "", street: a.street ?? "", postalCode: a.postalCode ?? "", instructions: a.instructions ?? "", isDefault: a.isDefault })}>Edit</button><button className="link-underline text-red-800" onClick={() => setDel(a)}>Delete</button></div>
          </li>))}</ul>}
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Delete this address?" description="This can't be undone." confirmLabel="Delete" danger loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
    </div>
  );
}
