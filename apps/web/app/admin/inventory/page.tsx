"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { INVENTORY_REASONS } from "@kivana/shared";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import { Badge, Button, Dialog, DialogContent, Field, Input, Select } from "@/components/ui/primitives";
import { PageHeader, Pager, Table, Td, Toggle } from "@/components/admin/ui";

interface Row { variantId: string; quantity: number; lowStockThreshold: number; isLow: boolean; variant: { name: string; sku: string; isActive: boolean; product: { name: string } } }
interface Move { id: string; delta: number; quantityAfter: number; reason: string; note: string | null; createdAt: string; variant: { name: string; sku: string; product: { name: string } } }

function Inner() {
  const qc = useQueryClient();
  const [lowOnly, setLowOnly] = useState(useSearchParams().get("low") === "1");
  const [adj, setAdj] = useState<Row | null>(null);
  const [form, setForm] = useState({ delta: "", reason: "restock", note: "" });
  const [page, setPage] = useState(1);
  const { data } = useQuery({ queryKey: ["admin", "inventory", lowOnly], queryFn: async () => (await api<Row[]>(`/admin/inventory?lowOnly=${lowOnly}`)).data });
  const { data: moves } = useQuery({ queryKey: ["admin", "movements", page], queryFn: () => api<Move[]>(`/admin/inventory/movements?page=${page}&pageSize=15`) });
  const mut = useMutation({
    mutationFn: () => api("/admin/inventory/adjustments", { method: "POST", json: { variantId: adj!.variantId, delta: Number(form.delta), reason: form.reason, note: form.note || undefined } }),
    onSuccess: () => { toast.success("Stock updated"); setAdj(null); qc.invalidateQueries({ queryKey: ["admin", "inventory"] }); qc.invalidateQueries({ queryKey: ["admin", "movements"] }); qc.invalidateQueries({ queryKey: ["admin", "dashboard"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="Inventory" subtitle="Stock is reduced automatically when a payment is confirmed and restored on eligible cancellations/refunds." actions={<Toggle checked={lowOnly} onChange={setLowOnly} label="Low stock only" />} />
      <Table head={["Product", "Variant", "SKU", "In stock", "Alert at", ""]} empty="Nothing to show.">
        {data?.filter((r) => r.variant.isActive).map((r) => (
          <tr key={r.variantId}><Td className="font-medium text-cocoa">{r.variant.product.name}</Td><Td>{r.variant.name}</Td><Td className="text-muted">{r.variant.sku}</Td>
            <Td>{r.quantity} {r.quantity === 0 ? <Badge tone="red">Out</Badge> : r.isLow ? <Badge tone="amber">Low</Badge> : null}</Td><Td>{r.lowStockThreshold}</Td>
            <Td className="text-right"><button className="link-underline" onClick={() => { setAdj(r); setForm({ delta: "", reason: "restock", note: "" }); }}>Adjust</button></Td></tr>
        ))}
      </Table>
      <h2 className="mb-4 mt-10 text-2xl">Stock movement history</h2>
      <Table head={["When", "Product", "Change", "After", "Reason", "Note"]} empty="No movements yet.">
        {moves?.data.map((m) => (
          <tr key={m.id}><Td className="whitespace-nowrap">{fmtDateTime(m.createdAt)}</Td><Td>{m.variant.product.name} <span className="text-muted">· {m.variant.name}</span></Td>
            <Td className={m.delta < 0 ? "text-red-700" : "text-emerald-800"}>{m.delta > 0 ? "+" : ""}{m.delta}</Td><Td>{m.quantityAfter}</Td><Td className="capitalize">{m.reason.replace(/_/g, " ")}</Td><Td className="text-muted">{m.note}</Td></tr>
        ))}
      </Table>
      <Pager page={page} totalPages={moves?.meta?.totalPages ?? 1} onChange={setPage} />
      <Dialog open={!!adj} onOpenChange={(o) => !o && setAdj(null)}>
        <DialogContent title="Adjust stock" description={adj ? `${adj.variant.product.name} · ${adj.variant.name} (currently ${adj.quantity})` : ""}>
          <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
            <Field label="Change (+ add, − remove)"><Input type="number" required step={1} value={form.delta} onChange={(e) => setForm({ ...form, delta: e.target.value })} placeholder="e.g. 20 or -3" /></Field>
            <Field label="Reason"><Select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>{INVENTORY_REASONS.filter((r) => !["sale", "order_cancelled", "refund_restock"].includes(r)).map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}</Select></Field>
            <Field label="Note"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
            <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setAdj(null)}>Cancel</Button><Button type="submit" loading={mut.isPending}>Apply</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
export default function AdminInventory() { return <Suspense><Inner /></Suspense>; }
