"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fmtDate, formatKES } from "@/lib/utils";
import type { Order } from "@/types";
import { buttonClass, EmptyState, Button, Skeleton } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ["my-orders", page], queryFn: () => api<Order[]>(`/customers/me/orders?page=${page}&pageSize=10`) });
  if (isLoading) return <Skeleton className="h-48 w-full" />;
  const orders = data?.data ?? [];
  if (!orders.length) return <EmptyState title="No orders yet" body="When you place an order it will appear here." action={<Link href="/shop" className={buttonClass({})}>Start shopping</Link>} />;
  return (
    <div>
      <h2 className="text-3xl">Order history</h2>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {orders.map((o) => (
          <li key={o.id}>
            <Link href={`/account/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 py-5 hover:bg-surface/60">
              <div><p className="font-medium text-cocoa">{o.orderNumber}</p><p className="text-sm text-muted">{fmtDate(o.createdAt)} · {o.orderItems?.length ?? 0} item(s)</p></div>
              <div className="flex items-center gap-4"><StatusBadge status={o.status} /><span>{formatKES(o.grandTotal)}</span></div>
            </Link>
          </li>
        ))}
      </ul>
      {data?.meta && data.meta.totalPages > 1 && <div className="mt-6 flex items-center justify-center gap-3"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-sm text-muted">Page {page} of {data.meta.totalPages}</span><Button variant="outline" size="sm" disabled={page >= data.meta.totalPages} onClick={() => setPage(page + 1)}>Next</Button></div>}
    </div>
  );
}
