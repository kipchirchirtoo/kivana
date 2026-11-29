"use client";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Skeleton } from "@/components/ui/primitives";
import { PageHeader } from "@/components/admin/ui";
import { ProductForm } from "@/components/admin/product-form";

export default function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading, error } = useQuery({ queryKey: ["admin", "product", id], queryFn: async () => (await api<any>(`/admin/products/${id}`)).data, gcTime: 0 });
  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !data) return <p className="text-red-700">Product not found.</p>;
  return <><PageHeader title={data.name} subtitle={data.isSampleData ? "Sample data: confirm prices, sizes and stock before selling." : undefined} /><ProductForm product={data} /></>;
}
