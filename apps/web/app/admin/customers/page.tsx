"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { fmtDate, formatKES } from "@/lib/utils";
import { Badge, Input } from "@/components/ui/primitives";
import { PageHeader, Pager, Table, Td, useDebounced } from "@/components/admin/ui";

interface C { id: string; email: string; fullName: string | null; phone: string | null; isActive: boolean; createdAt: string; lifetimeSpend: number; orderCount: number }

export default function AdminCustomers() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "customers", dq, page], queryFn: () => api<C[]>(`/admin/customers${qs({ q: dq, page, pageSize: 20 })}`) });
  return (
    <>
      <PageHeader title="Customers" />
      <Input className="mb-4 max-w-md" placeholder="Search name, email or phone" aria-label="Search customers" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <Table head={["Customer", "Phone", "Joined", "Orders", "Lifetime spend", "Status"]} empty={isLoading ? "Loading…" : "No customers yet. Shoppers appear here once they create an account or place an order. Staff are listed under Staff & POS access."}>
        {data?.data.map((c) => (
          <tr key={c.id} className="hover:bg-surface/40"><Td><Link href={`/admin/customers/${c.id}`} className="font-medium text-cocoa hover:text-clay">{c.fullName || "-"}</Link><br /><span className="text-xs text-muted">{c.email}</span></Td>
            <Td>{c.phone ?? "-"}</Td><Td>{fmtDate(c.createdAt)}</Td><Td>{c.orderCount}</Td><Td>{formatKES(c.lifetimeSpend)}</Td><Td><Badge tone={c.isActive ? "green" : "red"}>{c.isActive ? "Active" : "Suspended"}</Badge></Td></tr>
        ))}
      </Table>
      <Pager page={page} totalPages={data?.meta?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
