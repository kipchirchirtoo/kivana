"use client";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useCart } from "@/stores/cart";
import type { PublicSettings, Quote } from "@/types";

export interface Me { id: string; email: string; isAdmin: boolean; isStaff?: boolean; aal?: "aal1" | "aal2" | null; mfaRequired?: boolean; mfaEnrolled?: boolean; hasPin?: boolean; idleMinutes?: number | null; fullName: string | null; phone: string | null }

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api<{ user: Me | null }>("/auth/me")).data.user,
    staleTime: 60_000,
  });
}

export function usePublicSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: async () => (await api<PublicSettings>("/settings/public")).data, staleTime: 5 * 60_000 });
}

export function useQuote(opts: { country?: string; county?: string | null; shippingMethod?: string; discountCode?: string }) {
  const lines = useCart((s) => s.lines);
  const items = lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }));
  return useQuery({
    queryKey: ["quote", items, opts],
    enabled: items.length > 0,
    placeholderData: (prev) => prev,
    queryFn: async () => (await api<Quote>("/cart/quote", { method: "POST", json: { items, country: opts.country ?? "KE", county: opts.county ?? null, shippingMethod: opts.shippingMethod, discountCode: opts.discountCode || undefined } })).data,
  });
}

export function useWishlistIds() {
  const { data: me } = useMe();
  return useQuery({ queryKey: ["wishlist-ids"], enabled: !!me, queryFn: async () => (await api<string[]>("/wishlist/ids")).data });
}

export function useToggleWishlist() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  return useMutation({
    mutationFn: async ({ productId, on }: { productId: string; on: boolean }) => {
      if (!me) throw new ApiError(401, "UNAUTHORIZED", "Sign in to save items to your wishlist.");
      await api(`/wishlist/${productId}`, { method: on ? "PUT" : "DELETE" });
    },
    onSuccess: (_d, v) => { qc.invalidateQueries({ queryKey: ["wishlist-ids"] }); qc.invalidateQueries({ queryKey: ["wishlist"] }); toast.success(v.on ? "Saved to your wishlist" : "Removed from wishlist"); },
    onError: (e: Error) => toast.error(e.message),
  });
}
