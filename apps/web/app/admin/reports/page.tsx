"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { buttonClass, Select } from "@/components/ui/primitives";
import { Card, PageHeader, Table, Td } from "@/components/admin/ui";

interface A { revenueSeries: { date: string; revenue: number; orders: number }[]; productPerformance: { name: string; units: number; revenue: number }[]; customerGrowth: { date: string; signups: number }[]; paymentBreakdown: { method: string; orders: number; revenue: number }[]; channelBreakdown?: { channel: string; orders: number; revenue: number }[] }
const axis = { tick: { fontSize: 11, fill: "#6e6479" }, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { border: "1px solid #e9e2f2", borderRadius: 0 } };

export default function AdminReports() {
  const [period, setPeriod] = useState<"day" | "week" | "month" | "year">("day");
  const { data } = useQuery({ queryKey: ["admin", "analytics", period], queryFn: async () => (await api<A>(`/admin/analytics?period=${period}`)).data });
  const exp = (type: string) => <a href={`/api/admin/reports/export?type=${type}&period=${period}`} className={buttonClass({ variant: "outline", size: "sm" })}><Download className="h-4 w-4" />CSV</a>;
  const noData = !data || data.revenueSeries.length === 0;
  return (
    <>
      <PageHeader title="Reports" subtitle="Computed live from orders in the last 90 days. Revenue counts paid, non-refunded orders."
        actions={<Select aria-label="Group by" value={period} onChange={(e) => setPeriod(e.target.value as any)} className="!h-10 w-40"><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Yearly</option></Select>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><div className="flex items-center justify-between"><h2 className="text-2xl">Revenue</h2>{exp("revenue")}</div>
          {noData ? <p className="py-16 text-center text-sm text-muted">No orders in this period.</p> : <div className="mt-4 h-60" role="img" aria-label="Revenue over time"><ResponsiveContainer><BarChart data={data.revenueSeries}><CartesianGrid stroke="#e9e2f2" vertical={false} /><XAxis dataKey="date" {...axis} minTickGap={20} /><YAxis {...axis} width={48} /><Tooltip {...tip} formatter={(v: number) => formatKES(v)} /><Bar dataKey="revenue" fill="#2b2433" /></BarChart></ResponsiveContainer></div>}</Card>
        <Card><h2 className="text-2xl">Orders over time</h2>
          {noData ? <p className="py-16 text-center text-sm text-muted">No orders in this period.</p> : <div className="mt-4 h-60" role="img" aria-label="Orders over time"><ResponsiveContainer><LineChart data={data.revenueSeries}><CartesianGrid stroke="#e9e2f2" vertical={false} /><XAxis dataKey="date" {...axis} minTickGap={20} /><YAxis {...axis} width={32} allowDecimals={false} /><Tooltip {...tip} /><Line dataKey="orders" stroke="#8a7f99" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}</Card>
        <Card><h2 className="text-2xl">Customer growth</h2>
          {!data || data.customerGrowth.length === 0 ? <p className="py-16 text-center text-sm text-muted">No sign-ups in this period.</p> : <div className="mt-4 h-60" role="img" aria-label="New customers over time"><ResponsiveContainer><BarChart data={data.customerGrowth}><CartesianGrid stroke="#e9e2f2" vertical={false} /><XAxis dataKey="date" {...axis} minTickGap={20} /><YAxis {...axis} width={32} allowDecimals={false} /><Tooltip {...tip} /><Bar dataKey="signups" fill="#b3a9c2" /></BarChart></ResponsiveContainer></div>}</Card>
        <Card><div className="flex items-center justify-between"><h2 className="text-2xl">Payment methods</h2>{exp("payments")}</div>
          <div className="mt-4"><Table head={["Method", "Orders", "Revenue"]} empty="No paid orders yet.">{data?.paymentBreakdown.map((p) => <tr key={p.method}><Td className="">{p.method}</Td><Td>{p.orders}</Td><Td>{formatKES(p.revenue)}</Td></tr>)}</Table></div></Card>
      </div>
      <Card className="mt-6"><h2 className="text-2xl">Online vs in-store</h2>
        <div className="mt-4"><Table head={["Channel", "Orders", "Revenue"]} empty="No paid orders yet.">{data?.channelBreakdown?.map((c) => <tr key={c.channel}><Td className="font-medium text-cocoa">{c.channel === "pos" ? "In-store (POS)" : "Online"}</Td><Td>{c.orders}</Td><Td>{formatKES(c.revenue)}</Td></tr>)}</Table></div></Card>
      <div className="mt-6 flex items-center justify-between"><h2 className="text-2xl">Product performance</h2>{exp("products")}</div>
      <div className="mt-3"><Table head={["Product", "Units sold", "Revenue"]} empty="No sales yet.">{data?.productPerformance.map((p) => <tr key={p.name}><Td className="font-medium text-cocoa">{p.name}</Td><Td>{p.units}</Td><Td>{formatKES(p.revenue)}</Td></tr>)}</Table></div>
      <div className="mt-8 flex flex-wrap gap-3"><span className="text-sm text-muted">More exports:</span>{exp("inventory")} <span className="text-sm text-muted">inventory</span>{exp("customers")} <span className="text-sm text-muted">customers</span></div>
    </>
  );
}
