"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { slugify } from "@/lib/utils";
import type { Category } from "@/types";
import { Badge, Button, ConfirmDialog, Dialog, DialogContent, Field, Input, Textarea } from "@/components/ui/primitives";
import { PageHeader, Table, Td, Toggle } from "@/components/admin/ui";

type Draft = { id?: string; name: string; slug: string; description: string; imageUrl: string; isActive: boolean };
const blank: Draft = { name: "", slug: "", description: "", imageUrl: "", isActive: true };

export default function AdminCategories() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "categories"], queryFn: async () => (await api<Category[]>("/admin/categories")).data });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<Category | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "categories"] }); qc.invalidateQueries({ queryKey: ["categories"] }); };
  const save = useMutation({
    mutationFn: () => { const d = draft!; const body = { name: d.name, slug: d.slug, description: d.description || null, imageUrl: d.imageUrl || null, sortOrder: data?.find((c) => c.id === d.id)?.sortOrder ?? (data?.length ?? 0), isActive: d.isActive }; return d.id ? api(`/admin/categories/${d.id}`, { method: "PATCH", json: body }) : api("/admin/categories", { method: "POST", json: body }); },
    onSuccess: () => { toast.success("Category saved"); setDraft(null); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/categories/${id}`, { method: "DELETE" }), onSuccess: () => { toast.success("Category deleted"); setDel(null); refresh(); } });
  const reorder = useMutation({ mutationFn: (ids: string[]) => api("/admin/categories/reorder", { method: "PUT", json: { ids } }), onSuccess: refresh });
  const move = (i: number, d: -1 | 1) => { const ids = data!.map((c) => c.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; reorder.mutate(ids); };

  return (
    <>
      <PageHeader title="Categories" actions={<Button size="sm" onClick={() => setDraft({ ...blank })}>Add category</Button>} />
      <Table head={["Order", "Name", "Slug", "Status", ""]} empty="No categories yet.">
        {data?.map((c, i) => (
          <tr key={c.id}>
            <Td><div className="flex gap-1"><button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button><button aria-label="Move down" disabled={i === data.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button></div></Td>
            <Td className="font-medium text-cocoa">{c.name}</Td><Td className="text-muted">{c.slug}</Td><Td><Badge tone={c.isActive ? "green" : "default"}>{c.isActive ? "Active" : "Hidden"}</Badge></Td>
            <Td className="text-right"><button className="link-underline mr-4" onClick={() => setDraft({ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", imageUrl: c.imageUrl ?? "", isActive: c.isActive ?? true })}>Edit</button><button className="link-underline text-red-800" onClick={() => setDel(c)}>Delete</button></Td>
          </tr>
        ))}
      </Table>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent title={draft?.id ? "Edit category" : "New category"}>
          {draft && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <Field label="Name"><Input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, slug: draft.id ? draft.slug : slugify(e.target.value) })} /></Field>
            <Field label="Slug"><Input required value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></Field>
            <Field label="Description"><Textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            <Field label="Image URL (optional)"><Input type="url" value={draft.imageUrl} onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })} /></Field>
            <Toggle checked={draft.isActive} onChange={(v) => setDraft({ ...draft, isActive: v })} label="Visible in store" />
            <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`Delete “${del?.name}”?`} description="Products in this category won't be deleted; they'll just have no category." confirmLabel="Delete" danger loading={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} />
    </>
  );
}
