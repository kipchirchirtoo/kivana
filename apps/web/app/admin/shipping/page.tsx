"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KENYA_COUNTIES, SHIPPING_METHODS } from "@kivana/shared";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { Badge, Button, ConfirmDialog, Dialog, DialogContent, Field, Input, Select } from "@/components/ui/primitives";
import { Card, PageHeader, Toggle } from "@/components/admin/ui";

interface Zone { id: string; name: string; country: string; counties: string[]; active: boolean; codAvailable: boolean }
interface Rate { id: string; zoneId: string; method: string; label: string; fee: number; freeThreshold: number | null; estimatedDays: string | null; active: boolean }

export default function AdminShipping() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin", "shipping"], queryFn: async () => (await api<{ zones: Zone[]; rates: Rate[] }>("/admin/shipping")).data });
  const [zone, setZone] = useState<(Omit<Zone, "id"> & { id?: string }) | null>(null);
  const [rate, setRate] = useState<{ id?: string; zoneId: string; method: string; label: string; fee: string; freeThreshold: string; estimatedDays: string; active: boolean } | null>(null);
  const [del, setDel] = useState<{ kind: "zones" | "rates"; id: string; name: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "shipping"] });
  const onErr = (e: Error) => toast.error(e.message);

  const saveZone = useMutation({
    mutationFn: () => { const { id, ...b } = zone!; return id ? api(`/admin/shipping/zones/${id}`, { method: "PATCH", json: b }) : api("/admin/shipping/zones", { method: "POST", json: b }); },
    onSuccess: () => { toast.success("Zone saved"); setZone(null); refresh(); }, onError: onErr,
  });
  const saveRate = useMutation({
    mutationFn: () => { const { id, ...r } = rate!; const b = { ...r, fee: Number(r.fee), freeThreshold: r.freeThreshold === "" ? null : Number(r.freeThreshold), estimatedDays: r.estimatedDays || null }; return id ? api(`/admin/shipping/rates/${id}`, { method: "PATCH", json: b }) : api("/admin/shipping/rates", { method: "POST", json: b }); },
    onSuccess: () => { toast.success("Rate saved"); setRate(null); refresh(); }, onError: onErr,
  });
  const remove = useMutation({ mutationFn: () => api(`/admin/shipping/${del!.kind}/${del!.id}`, { method: "DELETE" }), onSuccess: () => { toast.success("Deleted"); setDel(null); refresh(); }, onError: onErr });

  return (
    <>
      <PageHeader title="Shipping & delivery" subtitle="Zones match by county first, then country, then “rest of world” (*). Fees are calculated on the server at checkout."
        actions={<Button size="sm" onClick={() => setZone({ name: "", country: "KE", counties: [], active: true, codAvailable: false })}>Add zone</Button>} />
      <div className="space-y-6">
        {data?.zones.map((z) => (
          <Card key={z.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-2xl">{z.name} {!z.active && <Badge>Inactive</Badge>} {z.codAvailable && <Badge tone="green">COD</Badge>}</h2><p className="text-sm text-muted">{z.country === "*" ? "Rest of world" : z.country}{z.counties.length ? ` · ${z.counties.join(", ")}` : " · whole country"}</p></div>
              <div className="flex gap-4 text-sm"><button className="link-underline" onClick={() => setZone(z)}>Edit zone</button><button className="link-underline text-red-800" onClick={() => setDel({ kind: "zones", id: z.id, name: z.name })}>Delete</button></div>
            </div>
            <ul className="mt-4 divide-y divide-line text-sm">
              {data.rates.filter((r) => r.zoneId === z.id).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="mr-2 text-xs text-muted">{r.method}</span>{r.label}{r.estimatedDays && <span className="text-muted"> · {r.estimatedDays}</span>}{!r.active && <Badge className="ml-2">Off</Badge>}</span>
                  <span className="flex items-center gap-4">{formatKES(r.fee)}{r.freeThreshold != null && <span className="text-xs text-muted">free over {formatKES(r.freeThreshold)}</span>}
                    <button className="link-underline" onClick={() => setRate({ id: r.id, zoneId: r.zoneId, method: r.method, label: r.label, fee: String(r.fee), freeThreshold: r.freeThreshold == null ? "" : String(r.freeThreshold), estimatedDays: r.estimatedDays ?? "", active: r.active })}>Edit</button>
                    <button className="link-underline text-red-800" onClick={() => setDel({ kind: "rates", id: r.id, name: r.label })}>Delete</button></span></li>
              ))}
            </ul>
            <Button size="sm" variant="soft" className="mt-3" onClick={() => setRate({ zoneId: z.id, method: "standard", label: "", fee: "0", freeThreshold: "", estimatedDays: "", active: true })}>Add rate</Button>
          </Card>
        ))}
        {data && data.zones.length === 0 && <p className="text-sm text-muted">No zones yet. Customers won't be able to check out until you add one.</p>}
      </div>

      <Dialog open={!!zone} onOpenChange={(o) => !o && setZone(null)}>
        <DialogContent title={zone?.id ? "Edit zone" : "New zone"}>
          {zone && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); saveZone.mutate(); }}>
            <Field label="Name"><Input required value={zone.name} onChange={(e) => setZone({ ...zone, name: e.target.value })} /></Field>
            <Field label="Country code" hint="Two-letter ISO code (KE) or * for rest of world"><Input required maxLength={2} value={zone.country} onChange={(e) => setZone({ ...zone, country: e.target.value.toUpperCase() })} /></Field>
            {zone.country === "KE" && <Field label="Counties" hint="Hold Ctrl/Cmd to select several. Leave empty for the whole country."><select multiple size={6} className="w-full border border-line bg-white p-2 text-sm" value={zone.counties} onChange={(e) => setZone({ ...zone, counties: Array.from(e.target.selectedOptions).map((o) => o.value) })}>{KENYA_COUNTIES.map((c) => <option key={c}>{c}</option>)}</select></Field>}
            <Toggle checked={zone.active} onChange={(v) => setZone({ ...zone, active: v })} label="Active" />
            <Toggle checked={zone.codAvailable} onChange={(v) => setZone({ ...zone, codAvailable: v })} label="Cash on delivery available here" />
            <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setZone(null)}>Cancel</Button><Button type="submit" loading={saveZone.isPending}>Save</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
      <Dialog open={!!rate} onOpenChange={(o) => !o && setRate(null)}>
        <DialogContent title={rate?.id ? "Edit rate" : "New rate"}>
          {rate && <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); saveRate.mutate(); }}>
            <Field label="Method"><Select value={rate.method} onChange={(e) => setRate({ ...rate, method: e.target.value })}>{SHIPPING_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
            <Field label="Label shown to customers"><Input required value={rate.label} onChange={(e) => setRate({ ...rate, label: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Fee (KES)"><Input type="number" min={0} required value={rate.fee} onChange={(e) => setRate({ ...rate, fee: e.target.value })} /></Field><Field label="Free over (KES)"><Input type="number" min={0} value={rate.freeThreshold} onChange={(e) => setRate({ ...rate, freeThreshold: e.target.value })} /></Field></div>
            <Field label="Estimated time"><Input placeholder="1-2 days" value={rate.estimatedDays} onChange={(e) => setRate({ ...rate, estimatedDays: e.target.value })} /></Field>
            <Toggle checked={rate.active} onChange={(v) => setRate({ ...rate, active: v })} label="Active" />
            <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={() => setRate(null)}>Cancel</Button><Button type="submit" loading={saveRate.isPending}>Save</Button></div>
          </form>}
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} title={`Delete “${del?.name}”?`} description={del?.kind === "zones" ? "All rates in this zone will be deleted too." : "This can't be undone."} confirmLabel="Delete" danger loading={remove.isPending} onConfirm={() => remove.mutate()} />
    </>
  );
}
