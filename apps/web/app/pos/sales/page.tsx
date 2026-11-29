"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { formatKES } from "@/lib/utils";
import { Badge, Button, Dialog, DialogContent, Input } from "@/components/ui/primitives";
import { Receipt } from "@/components/pos/receipt";
import type { PosSale } from "@/components/pos/types";

interface Day { date: string; sales: PosSale[]; totals: { count: number; revenue: number; byMethod: Record<string, { count: number; total: number }> } }
const METHOD: Record<string, string> = { cash: "Cash", mpesa: "M-PESA", card: "Card" };
const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

export default function PosSalesPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [date, setDate] = useState(today());
  const [open, setOpen] = useState<PosSale | null>(null);
  const [reason, setReason] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["pos-sales", date], refetchInterval: 30_000,
    queryFn: async () => (await api<Day>(`/pos/sales?date=${date}`)).data,
  });

  const voidSale = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await api(`/pos/sales/${open.id}/void`, { method: "POST", json: { reason, pin } });
      toast.success("Sale voided and stock restored.");
      setOpen(null); setReason(""); setPin("");
      qc.invalidateQueries({ queryKey: ["pos-sales"] }); qc.invalidateQueries({ queryKey: ["pos-catalog"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const t = data?.totals;
  return (
    <div className="h-full overflow-y-auto p-3 sm:p-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="eyebrow">{me?.isAdmin ? "All tills" : "Your sales"}</p><h1 className="font-serif text-[32px] font-light">Sales</h1></div>
          <Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className="h-11 w-auto" aria-label="Date" />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-[12px] bg-white p-4 shadow-shallow sm:col-span-2"><p className="text-[12px] text-muted">Total sales</p><p className="font-serif text-[36px] font-light leading-tight">{formatKES(t?.revenue ?? 0)}</p><p className="text-[12px] text-muted">{t?.count ?? 0} completed</p></div>
          {["cash", "mpesa", "card"].slice(0, 2).map((m) => (
            <div key={m} className="rounded-[12px] bg-white p-4 shadow-shallow"><p className="text-[12px] text-muted">{METHOD[m]}</p><p className="text-[22px] font-medium">{formatKES(t?.byMethod[m]?.total ?? 0)}</p><p className="text-[12px] text-muted">{t?.byMethod[m]?.count ?? 0} sales</p></div>
          ))}
        </div>
        {(t?.byMethod.card?.count ?? 0) > 0 && <p className="mt-2 text-[13px] text-muted">Card: {formatKES(t!.byMethod.card.total)} ({t!.byMethod.card.count} sales)</p>}

        <div className="mt-6 overflow-hidden rounded-[12px] bg-white shadow-shallow">
          {isLoading ? <p className="p-8 text-center text-muted">Loading…</p> : !data?.sales.length ? <p className="p-8 text-center text-muted">No sales on this day.</p> : data.sales.map((s) => (
            <button key={s.id} onClick={() => setOpen(s)} className="flex w-full items-center gap-4 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{s.orderNumber} <span className="font-normal text-muted">· {new Date(s.createdAt).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}</span></p>
                <p className="truncate text-[12px] text-muted">{s.orderItems.map((i) => `${i.quantity}× ${i.productName}`).join(", ")}</p>
              </div>
              <Badge>{METHOD[s.paymentMethod]}</Badge>
              <Badge tone={s.status === "delivered" ? "green" : "red"}>{s.status === "delivered" ? "Paid" : s.status === "awaiting_payment" ? "Unpaid" : s.status}</Badge>
              <p className="w-24 text-right text-[14px] font-medium">{formatKES(Number(s.grandTotal))}</p>
            </button>
          ))}
        </div>
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent title="Sale" className="left-1/2 top-1/2 max-h-[92dvh] w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[24px] p-6">
          {open && (
            <>
              <div className="rounded-[12px] border border-line"><Receipt sale={open} /></div>
              <Button variant="outline" className="mt-4 w-full" onClick={() => window.print()}><Printer className="h-4 w-4" />Reprint receipt</Button>
              {me?.isAdmin && open.status === "delivered" && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[13px] font-medium">Void this sale (restocks items)</p>
                  <Input className="mt-2" placeholder="Reason, e.g. customer returned items" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Input className="mt-2" type="password" inputMode="numeric" maxLength={6} placeholder="Your PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} aria-label="Your PIN" autoComplete="off" />
                  <Button variant="danger" className="mt-2 w-full" disabled={reason.trim().length < 3 || pin.length < 4} loading={busy} onClick={voidSale}>Void sale</Button>
                  <p className="mt-2 text-[12px] text-muted">Hand any cash refund back at the till. M-PESA and card refunds are made outside this system.</p>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
