import type { Metadata } from "next";
import { Suspense } from "react";
import { ShopClient } from "@/components/product/shop-client";
import { ProductGridSkeleton } from "@/components/product/product-card";

export const metadata: Metadata = {
  title: "Shop",
  description: "Shop Kenyan-made body butters, body scrubs, cleansers, lotions and oils from Kivana Care.",
};

export default function ShopPage() {
  return (
    <div className="container-page py-12 lg:py-16">
      <p className="eyebrow">Kivana Care</p>
      <h1 className="mt-2 text-5xl lg:text-6xl">Shop</h1>
      <Suspense fallback={<div className="mt-12"><ProductGridSkeleton /></div>}><ShopClient /></Suspense>
    </div>
  );
}
