"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@kivana/shared";
import { api, qs } from "@/lib/api";
import { fmtDateTime, formatKES, STATUS_LABEL } from "@/lib/utils";
import type { Order } from "@/types";
import { buttonClass, Input, Select } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { PageHeader, Pager, Table, Td, useDebounced } from "@/components/admin/ui";

export default function AdminOrders() {
  const [f, setF] = useState({ q: "", status: "", paymentStatus: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const q = useDebounced(f.q);
  const filters = { q, status: f.status, paymentStatus: f.paymentStatus, from: f.from ? new Date(f.from).toISOString() : "", to: f.to ? new Date(f.to + "T23:59:59").toISOString() : "" };
  const { data, isLoading } = useQuery({ queryKey: ["admin", "orders", filters, page], queryFn: () => api<Order[]>(`/admin/orders${qs({ ...filters, page, pageSize: 20 })}`) });
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(1); };
  return (
    <>
      <PageHeader title="Orders" actions={<a href={`/api/admin/orders/export${qs(filters)}`} className={buttonClass({ variant: "outline", size: "sm" })}><Download className="h-4 w-4" />Export CSV</a>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input placeholder="Search order, name, email, phone" aria-label="Search orders" value={f.q} onChange={(e) => set("q", e.target.value)} />
        <Select aria-label="Order status" value={f.status} onChange={(e) => set("status", e.target.value)}><option value="">All fulfilment statuses</option>{ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</Select>
        <Select aria-label="Payment status" value={f.paymentStatus} onChange={(e) => set("paymentStatus", e.target.value)}><option value="">All payment statuses</option>{PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</Select>
        <Input type="date" aria-label="From date" value={f.from} onChange={(e) => set("from", e.target.value)} />
        <Input type="date" aria-label="To date" value={f.to} onChange={(e) => set("to", e.target.value)} />
      </div>
      <Table head={["Order", "Date", "Customer", "Payment", "Status", "Total"]} empty={isLoading ? "Loading…" : "No orders match these filters."}>
        {data?.data.map((o) => (
          <tr key={o.id} className="hover:bg-surface/40">
            <Td><Link href={`/admin/orders/${o.id}`} className="font-medium text-cocoa hover:text-clay">{o.orderNumber}</Link></Td>
            <Td className="whitespace-nowrap">{fmtDateTime(o.createdAt)}</Td>
            <Td>{o.customerName}<br /><span className="text-xs text-muted">{o.customerEmail}</span></Td>
            <Td><span className="mr-2 text-xs text-muted">{o.paymentMethod}</span><StatusBadge status={o.paymentStatus} /></Td>
            <Td><StatusBadge status={o.status} /></Td>
            <Td className="whitespace-nowrap">{formatKES(o.grandTotal)}</Td>
          </tr>
        ))}
      </Table>
      <Pager page={page} totalPages={data?.meta?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
