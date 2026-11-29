"use client";
import { Heart } from "lucide-react";
import { useToggleWishlist, useWishlistIds } from "@/hooks/use-api";
import { cn } from "@/lib/utils";

export function WishlistButton({ productId, className, label }: { productId: string; className?: string; label?: boolean }) {
  const { data: ids } = useWishlistIds();
  const toggle = useToggleWishlist();
  const on = !!ids?.includes(productId);
  return (
    <button
      type="button" aria-pressed={on} aria-label={on ? "Remove from wishlist" : "Add to wishlist"}
      disabled={toggle.isPending}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle.mutate({ productId, on: !on }); }}
      className={cn("inline-flex items-center gap-2 text-cocoa transition hover:text-clay", className)}
    >
      <Heart className={cn("h-5 w-5", on && "fill-cocoa")} />
      {label && <span className="text-[13px] tracking-[0.02em]">{on ? "Saved" : "Save"}</span>}
    </button>
  );
}
