"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Product } from "@/types";
import { buttonClass, EmptyState } from "@/components/ui/primitives";
import { ProductCard, ProductGridSkeleton } from "@/components/product/product-card";

export default function WishlistPage() {
  const { data, isLoading } = useQuery({ queryKey: ["wishlist"], queryFn: async () => (await api<Product[]>("/wishlist")).data });
  return (
    <div>
      <h2 className="text-3xl">Wishlist</h2>
      <div className="mt-6">
        {isLoading ? <ProductGridSkeleton count={4} />
          : !data?.length ? <EmptyState title="Your wishlist is empty" body="Tap the heart on any product to save it here." action={<Link href="/shop" className={buttonClass({})}>Browse products</Link>} />
          : <div className="grid grid-cols-2 gap-x-4 gap-y-10 xl:grid-cols-3">{data.map((p) => <ProductCard key={p.id} product={p} />)}</div>}
      </div>
    </div>
  );
}
