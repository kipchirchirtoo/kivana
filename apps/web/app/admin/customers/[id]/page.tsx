"use client";
import Link from "next/link";
import { use, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { fmtDate, formatKES } from "@/lib/utils";
import type { Address, Order } from "@/types";
import { Badge, Button, ConfirmDialog, Skeleton } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card, PageHeader, Stat, Table, Td } from "@/components/admin/ui";

interface Detail { profile: { id: string; email: string; fullName: string | null; phone: string | null; isActive: boolean; createdAt: string }; orders: Order[]; addresses: Address[]; lifetimeSpend: number }

export default function AdminCustomer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const { data: d, isLoading } = useQuery({ queryKey: ["admin", "customer", id], queryFn: async () => (await api<Detail>(`/admin/customers/${id}`)).data });
  const toggle = useMutation({
    mutationFn: (isActive: boolean) => api(`/admin/customers/${id}`, { method: "PATCH", json: { isActive } }),
    onSuccess: () => { toast.success("Account updated"); setConfirm(false); qc.invalidateQueries({ queryKey: ["admin", "customer", id] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (isLoading || !d) return <Skeleton className="h-80" />;
  const p = d.profile;
  return (
    <>
      <PageHeader title={p.fullName || p.email} subtitle={`${p.email} · joined ${fmtDate(p.createdAt)}`}
        actions={<><Badge tone={p.isActive ? "green" : "red"}>{p.isActive ? "Active" : "Suspended"}</Badge><Button size="sm" variant={p.isActive ? "danger" : "primary"} onClick={() => (p.isActive ? setConfirm(true) : toggle.mutate(true))}>{p.isActive ? "Suspend account" : "Reactivate"}</Button></>} />
      <div className="grid gap-4 sm:grid-cols-3"><Stat label="Lifetime spend" value={formatKES(d.lifetimeSpend)} /><Stat label="Orders" value={String(d.orders.length)} /><Stat label="Phone" value={p.phone ?? "-"} /></div>
      <h2 className="mb-4 mt-8 text-2xl">Orders</h2>
      <Table head={["Order", "Date", "Status", "Total"]} empty="No orders yet.">
        {d.orders.map((o) => <tr key={o.id}><Td><Link href={`/admin/orders/${o.id}`} className="font-medium text-cocoa hover:text-clay">{o.orderNumber}</Link></Td><Td>{fmtDate(o.createdAt)}</Td><Td><StatusBadge status={o.status} /></Td><Td>{formatKES(o.grandTotal)}</Td></tr>)}
      </Table>
      <h2 className="mb-4 mt-8 text-2xl">Addresses</h2>
      {d.addresses.length === 0 ? <p className="text-sm text-muted">No saved addresses.</p> : <div className="grid gap-4 sm:grid-cols-2">{d.addresses.map((a) => <Card key={a.id} className="text-sm leading-relaxed"><p className="font-medium text-cocoa">{a.label || a.town}</p>{a.fullName}<br />{a.street} {a.estate}<br />{a.town}, {a.county}<br />{a.phone}</Card>)}</div>}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Suspend this account?" description="They will be signed out of the storefront and unable to sign in until reactivated. Existing orders are unaffected." confirmLabel="Suspend" danger loading={toggle.isPending} onConfirm={() => toggle.mutate(false)} />
    </>
  );
}
