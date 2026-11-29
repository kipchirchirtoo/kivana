"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import { Badge, Button, Select } from "@/components/ui/primitives";
import { PageHeader, Pager, Table, Td } from "@/components/admin/ui";

interface R { id: string; rating: number; title: string | null; body: string; isApproved: boolean; isVerifiedPurchase: boolean; createdAt: string; product: { name: string }; profile: { fullName: string | null; email: string } | null }

export default function AdminReviews() {
  const qc = useQueryClient();
  const [approved, setApproved] = useState("false");
  const [page, setPage] = useState(1);
  const { data } = useQuery({ queryKey: ["admin", "reviews", approved, page], queryFn: () => api<R[]>(`/admin/reviews?approved=${approved}&page=${page}&pageSize=20`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "reviews"] });
  const set = useMutation({ mutationFn: (v: { id: string; isApproved: boolean }) => api(`/admin/reviews/${v.id}`, { method: "PATCH", json: { isApproved: v.isApproved } }), onSuccess: () => { toast.success("Review updated"); refresh(); } });
  const del = useMutation({ mutationFn: (id: string) => api(`/admin/reviews/${id}`, { method: "DELETE" }), onSuccess: () => { toast.success("Review deleted"); refresh(); } });
  return (
    <>
      <PageHeader title="Reviews" subtitle="Customer reviews are held until you approve them." actions={<Select aria-label="Filter" value={approved} onChange={(e) => { setApproved(e.target.value); setPage(1); }} className="!h-10 w-48"><option value="false">Awaiting approval</option><option value="true">Approved</option></Select>} />
      <Table head={["Product", "Review", "Customer", "Date", ""]} empty="No reviews here.">
        {data?.data.map((r) => (
          <tr key={r.id}><Td>{r.product.name}</Td><Td className="max-w-md"><span className="text-clay">{"★".repeat(r.rating)}</span> {r.isVerifiedPurchase && <Badge tone="green">Verified</Badge>}<br />{r.title && <strong>{r.title}. </strong>}{r.body}</Td><Td>{r.profile?.fullName ?? r.profile?.email}</Td><Td>{fmtDate(r.createdAt)}</Td>
            <Td className="whitespace-nowrap text-right"><Button size="sm" variant={r.isApproved ? "ghost" : "primary"} onClick={() => set.mutate({ id: r.id, isApproved: !r.isApproved })}>{r.isApproved ? "Unapprove" : "Approve"}</Button> <button className="link-underline ml-2 text-red-800" onClick={() => del.mutate(r.id)}>Delete</button></Td></tr>
        ))}
      </Table>
      <Pager page={page} totalPages={data?.meta?.totalPages ?? 1} onChange={setPage} />
    </>
  );
}
