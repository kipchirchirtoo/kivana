"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { fmtDate, formatKES } from "@/lib/utils";
import { Skeleton } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/admin/status-badge";
import { Card, PageHeader, Stat, Table, Td } from "@/components/admin/ui";

interface Dash {
  totalRevenue: number; totalOrders: number; pendingOrders: number; completedOrders: number; averageOrderValue: number; totalCustomers: number; lowStockCount: number;
  bestSellers: { id: string; name: string; slug: string; salesCount: number }[]; revenueByDay: { date: string; revenue: number }[];
  recentOrders: { id: string; orderNumber: string; status: string; grandTotal: number; createdAt: string; customerName: string }[];
}

export default function AdminDashboard() {
  const { data: d, isLoading, error } = useQuery({ queryKey: ["admin", "dashboard"], queryFn: async () => (await api<Dash>("/admin/dashboard")).data });
  if (isLoading) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>;
  if (error || !d) return <p className="text-red-700">Couldn't load the dashboard: {(error as Error)?.message}</p>;
  const empty = d.totalOrders === 0;
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Live figures from your orders. Revenue counts paid, non-refunded orders only." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Revenue" value={formatKES(d.totalRevenue)} />
        <Stat label="Orders" value={String(d.totalOrders)} />
        <Stat label="Pending" value={String(d.pendingOrders)} hint="Pending or awaiting payment" />
        <Stat label="Completed" value={String(d.completedOrders)} hint="Delivered" />
        <Stat label="Avg. order value" value={formatKES(d.averageOrderValue)} />
        <Stat label="Customers" value={String(d.totalCustomers)} />
        <Link href="/admin/inventory?low=1"><Stat label="Low stock" value={String(d.lowStockCount)} hint="Variants at or below threshold" /></Link>
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <h2 className="text-2xl">Revenue, last 30 days</h2>
          {empty ? <p className="py-16 text-center text-sm text-muted">No orders yet. Revenue will appear here once customers start buying.</p> : (
            <div className="mt-4 h-64" role="img" aria-label="Daily revenue for the last 30 days">
              <ResponsiveContainer>
                <AreaChart data={d.revenueByDay} margin={{ left: 0, right: 8, top: 8 }}>
                  <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8a7f99" stopOpacity={0.35} /><stop offset="100%" stopColor="#8a7f99" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#e9e2f2" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} tick={{ fontSize: 11, fill: "#6e6479" }} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11, fill: "#6e6479" }} tickLine={false} axisLine={false} width={48} />
                  <Tooltip formatter={(v: number) => formatKES(v)} labelFormatter={(l) => fmtDate(String(l))} contentStyle={{ border: "1px solid #e9e2f2", borderRadius: 0 }} />
                  <Area type="monotone" dataKey="revenue" stroke="#2b2433" strokeWidth={2} fill="url(#rev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>)}
        </Card>
        <Card>
          <h2 className="text-2xl">Bestsellers</h2>
          {d.bestSellers.length === 0 ? <p className="py-10 text-center text-sm text-muted">No sales yet.</p>
            : <ol className="mt-4 space-y-3 text-sm">{d.bestSellers.map((p, i) => <li key={p.id} className="flex justify-between"><span>{i + 1}. <Link href={`/admin/products/${p.id}`} className="hover:text-clay">{p.name}</Link></span><span className="text-muted">{p.salesCount} sold</span></li>)}</ol>}
        </Card>
      </div>
      <h2 className="mb-4 mt-10 text-2xl">Recent orders</h2>
      <Table head={["Order", "Customer", "Date", "Status", "Total"]} empty="No orders yet.">
        {d.recentOrders.map((o) => (
          <tr key={o.id}><Td><Link href={`/admin/orders/${o.id}`} className="font-medium text-cocoa hover:text-clay">{o.orderNumber}</Link></Td><Td>{o.customerName}</Td><Td>{fmtDate(o.createdAt)}</Td><Td><StatusBadge status={o.status} /></Td><Td>{formatKES(o.grandTotal)}</Td></tr>
        ))}
      </Table>
    </>
  );
}
