"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { fmtDate, formatKES } from "@/lib/utils";
import { Badge, Button, ConfirmDialog, Dialog, DialogContent, Field, Input, Select } from "@/components/ui/primitives";
import { PageHeader, Table, Td, Toggle } from "@/components/admin/ui";

interface D { id: string; code: string; type: "percentage" | "fixed" | "free_shipping"; value: number; minSubtotal: number; startsAt: string | null; expiresAt: string | null; usageLimit: number | null; timesUsed: number; isActive: boolean }
type Draft = { id?: string; code: string; type: D["type"]; value: string; minSubtotal: string; expiresAt: string; usageLimit: string; isActive: boolean };
const blank: Draft = { code: "", type: "percentage", value: "10", minSubtotal: "0", expiresAt: "", usageLimit: "", isActive: true };
const describe = (d: D) => d.type === "percentage" ? `${d.value}% off` : d.type === "fixed" ? `${formatKES(d.value)} off` : "Free shipping";

export default function AdminDiscounts() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "discounts"], queryFn: async () => (await api<D[]>("/admin/discounts")).data });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [off, setOff] = useState<D | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "discounts"] });
  const save = useMutation({
    mutationFn: () => {
      const d = draft!;
      const body = { code: d.code.toUpperCase(), type: d.type, value: d.type === "free_shipping" ? 0 : Number(d.value), minSubtotal: Number(d.minSubtotal || 0), expiresAt: d.expiresAt ? new Date(d.expiresAt + "T23:59:59").toISOString() : null, usageLimit: d.usageLimit ? Number(d.usageLimit) : null, isActive: d.isActive };
      return d.id ? api(`/admin/discounts/${d.id}`, { method: "PATCH", json: body }) : api("/admin/discounts", { method: "POST", json: body });
    },
    onSuccess: () => { toast.success("Discount saved"); setDraft(null); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const deactivate = useMutation({ mutationFn: (id: string) => api(`/admin/discounts/${id}`, { method: "DELETE" }), onSuccess: () => { toast.success("Discount deactivated"); setOff(null); refresh(); } });
  return (
    <>
      <PageHeader title="Discounts" actions={<Button size="sm" onClick={() => setDraft({ ...blank })}>Create code</Button>} />
      <Table head={["Code", "Offer", "Minimum", "Expires", "Used", "Status", ""]} empty="No discount codes yet.">
        {data?.map((d) => (
          <tr key={d.id}><Td className="font-mono font-medium text-cocoa">{d.code}</Td><Td>{describe(d)}</Td><Td>{d.minSubtotal ? formatKES(d.minSubtotal) : "-"}</Td><Td>{d.expiresAt ? fmtDate(d.expiresAt) : "Never"}</Td><Td>{d.timesUsed}{d.usageLimit ? ` / ${d.usageLimit}` : ""}</Td>
            <Td><Badge tone={d.isActive ? "green" : "default"}>{d.isActive ? "Active" : "Inactive"}</Badge></Td>
            <Td className="text-right"><button className="link-underline mr-4" onClick={() => setDraft({ id: d.id, code: d.code, type: d.type, value: String(d.value), minSubtotal: String(d.minSubtotal), expiresAt: d.expiresAt?.slice(0, 10) ?? "", usageLimit: d.usageLimit ? String(d.usageLimit) : "", isActive: d.isActive })}>Edit</button>{d.isActive && <button className="link-underline text-red-800" onClick={() => setOff(d)}>Deactivate</button>}</Td></tr>
        ))}
      </Table>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent title={draft?.id ? "Edit discount" : "New discount code"}>
          {draft && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <Field label="Code"><Input required value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" /></Field>
            <Field label="Type"><Select value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as D["type"] })}><option value="percentage">Percentage off</option><option value="fixed">Fixed amount off (KES)</option><option value="free_shipping">Free shipping</option></Select></Field>
            {draft.type !== "free_shipping" && <Field label={draft.type === "percentage" ? "Percent" : "Amount (KES)"}><Input type="number" required min={1} max={draft.type === "percentage" ? 100 : undefined} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} /></Field>}
            <div className="grid grid-cols-2 gap-3"><Field label="Minimum purchase (KES)"><Input type="number" min={0} value={draft.minSubtotal} onChange={(e) => setDraft({ ...draft, minSubtotal: e.target.value })} /></Field><Field label="Usage limit"><Input type="number" min={1} value={draft.usageLimit} onChange={(e) => setDraft({ ...draft, usageLimit: e.target.value })} placeholder="Unlimited" /></Field></div>
            <Field label="Expires on"><Input type="date" value={draft.expiresAt} onChange={(e) => setDraft({ ...draft, expiresAt: e.target.value })} /></Field>
            <Toggle checked={draft.isActive} onChange={(v) => setDraft({ ...draft, isActive: v })} label="Active" />
            <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button type="submit" loading={save.isPending}>Save</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!off} onOpenChange={(o) => !o && setOff(null)} title={`Deactivate ${off?.code}?`} description="Customers will no longer be able to use this code. Past redemptions are kept." confirmLabel="Deactivate" danger loading={deactivate.isPending} onConfirm={() => off && deactivate.mutate(off.id)} />
    </>
  );
}
