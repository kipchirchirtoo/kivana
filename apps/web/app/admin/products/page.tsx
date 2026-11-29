"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, qs } from "@/lib/api";
import { formatKES } from "@/lib/utils";
import { Badge, buttonClass, ConfirmDialog, Input, Select } from "@/components/ui/primitives";
import { PageHeader, Pager, Table, Td, useDebounced } from "@/components/admin/ui";

interface Row { id: string; name: string; slug: string; status: string; isFeatured: boolean; isSampleData: boolean; category: { name: string } | null; productImages: { url: string }[]; productVariants: { id: string; price: number; isActive: boolean; inventory: { quantity: number } | { quantity: number }[] | null }[] }

const stockOf = (v: Row["productVariants"][number]) => (Array.isArray(v.inventory) ? v.inventory[0]?.quantity : v.inventory?.quantity) ?? 0;

export default function AdminProducts() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [archive, setArchive] = useState<Row | null>(null);
  const dq = useDebounced(q);
  const { data, isLoading } = useQuery({ queryKey: ["admin", "products", dq, status, page], queryFn: () => api<Row[]>(`/admin/products${qs({ q: dq, status, page, pageSize: 20 })}`) });
  const del = useMutation({
    mutationFn: (id: string) => api(`/admin/products/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Product archived"); setArchive(null); qc.invalidateQueries({ queryKey: ["admin", "products"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rows = data?.data ?? [];
  return (
    <>
      <PageHeader title="Products" actions={<Link href="/admin/products/new" className={buttonClass({ size: "sm" })}>Add product</Link>} />
      {rows.some((r) => r.isSampleData) && <p className="mb-4 border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Some products are <strong>sample data</strong>: their prices, sizes and stock are placeholders. Edit each one and untick “Sample data” once confirmed.</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px]">
        <Input placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></Select>
      </div>
      <Table head={["Product", "Category", "Price", "Stock", "Status", ""]} empty={isLoading ? "Loading…" : "No products found."}>
        {rows.map((p) => {
          const vs = p.productVariants.filter((v) => v.isActive);
          const prices = vs.map((v) => Number(v.price));
          const stock = vs.reduce((s, v) => s + stockOf(v), 0);
          return (
            <tr key={p.id} className="hover:bg-surface/40">
              <Td><Link href={`/admin/products/${p.id}`} className="font-medium text-cocoa hover:text-clay">{p.name}</Link>{p.isSampleData && <Badge tone="amber" className="ml-2">Sample</Badge>}{p.isFeatured && <Badge className="ml-2">Featured</Badge>}</Td>
              <Td>{p.category?.name ?? "-"}</Td>
              <Td>{prices.length ? (Math.min(...prices) === Math.max(...prices) ? formatKES(prices[0]) : `${formatKES(Math.min(...prices))}+`) : "-"}</Td>
              <Td className={stock === 0 ? "text-red-700" : ""}>{stock}</Td>
              <Td><Badge tone={p.status === "published" ? "green" : p.status === "draft" ? "amber" : "default"}>{p.status}</Badge></Td>
              <Td className="text-right"><Link href={`/admin/products/${p.id}`} className="link-underline mr-4">Edit</Link>{p.status !== "archived" && <button className="link-underline text-red-800" onClick={() => setArchive(p)}>Archive</button>}</Td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} totalPages={data?.meta?.totalPages ?? 1} onChange={setPage} />
      <ConfirmDialog open={!!archive} onOpenChange={(o) => !o && setArchive(null)} title={`Archive “${archive?.name}”?`} description="It will be hidden from the store. Past orders keep their details. You can republish it later by editing it." confirmLabel="Archive" danger loading={del.isPending} onConfirm={() => archive && del.mutate(archive.id)} />
    </>
  );
}
