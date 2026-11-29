"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { Badge, Button, Field, Input, Select } from "@/components/ui/primitives";
import { Card, PageHeader, Table, Td } from "@/components/admin/ui";

interface Member { userId: string; email: string | null; fullName: string | null; isActive: boolean; roles: ("admin" | "cashier")[]; twoStep: boolean; hasPin: boolean }

export default function AdminStaff() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data } = useQuery({ queryKey: ["admin", "staff"], queryFn: async () => (await api<Member[]>("/admin/staff")).data });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"cashier" | "admin">("cashier");
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "staff"] });
  const add = useMutation({
    mutationFn: () => api("/admin/staff", { method: "POST", json: { email, role } }),
    onSuccess: () => { toast.success("Access granted"); setEmail(""); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (v: { userId: string; role: string }) => api(`/admin/staff/${v.userId}/${v.role}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Access removed"); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const reset = useMutation({
    mutationFn: (userId: string) => api(`/admin/staff/${userId}/reset-security`, { method: "POST" }),
    onSuccess: () => { toast.success("Two-step verification and PIN reset. They'll set both up again at next sign-in."); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      <PageHeader title="Staff" subtitle="Cashiers can use the till (POS) only. Administrators can also manage products, stock, reports and settings." />
      <Card className="mb-6">
        <h2 className="text-2xl">Give someone access</h2>
        <p className="mt-1 text-sm text-muted">They must first create an account on the storefront with this email.</p>
        <form className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
          <Field label="Account email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Role"><Select value={role} onChange={(e) => setRole(e.target.value as any)}><option value="cashier">Cashier</option><option value="admin">Administrator</option></Select></Field>
          <Button type="submit" loading={add.isPending}>Grant access</Button>
        </form>
      </Card>
      <Table head={["Name", "Email", "Access", "Security", ""]} empty="No staff yet.">
        {data?.map((m) => (
          <tr key={m.userId}>
            <Td className="font-medium text-cocoa">{m.fullName ?? "-"}</Td><Td>{m.email}</Td>
            <Td><div className="flex gap-1">{m.roles.map((r) => <Badge key={r} tone={r === "admin" ? "dark" : "blue"}>{r === "admin" ? "Administrator" : "Cashier"}</Badge>)}</div></Td>
            <Td><div className="flex flex-wrap gap-1"><Badge tone={m.twoStep ? "green" : "amber"}>{m.twoStep ? "2-step on" : "2-step not set"}</Badge><Badge tone={m.hasPin ? "green" : "amber"}>{m.hasPin ? "PIN set" : "No PIN"}</Badge></div></Td>
            <Td className="text-right"><button className="link-underline ml-3" onClick={() => confirm(`Reset two-step verification and PIN for ${m.email}? They'll set both up again at next sign-in.`) && reset.mutate(m.userId)}>Reset security</button>{m.roles.map((r) => (m.userId === me?.id && r === "admin" ? null : <button key={r} className="link-underline ml-3 text-red-800" onClick={() => confirm(`Remove ${r} access for ${m.email}?`) && remove.mutate({ userId: m.userId, role: r })}>Remove {r}</button>))}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
