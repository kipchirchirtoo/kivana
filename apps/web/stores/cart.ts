"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product, Variant } from "@/types";

/** Display-only cart. Prices shown here are for first paint; the server quote is authoritative at checkout. */
export interface CartLine {
  variantId: string; productId: string; slug: string; name: string; variantName: string;
  image: string | null; unitPrice: number; quantity: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (p: Pick<Product, "id" | "slug" | "name" | "images">, v: Variant, qty?: number, openDrawer?: boolean) => void;
  setQty: (variantId: string, qty: number) => void;
  swapVariant: (oldId: string, v: Variant) => void;
  remove: (variantId: string) => void;
  clear: () => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [], open: false,
      setOpen: (open) => set({ open }),
      add: (p, v, qty = 1, openDrawer = true) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variantId === v.id);
          const lines = existing
            ? s.lines.map((l) => (l.variantId === v.id ? { ...l, quantity: Math.min(l.quantity + qty, 50) } : l))
            : [...s.lines, { variantId: v.id, productId: p.id, slug: p.slug, name: p.name, variantName: v.name, image: p.images[0]?.url ?? null, unitPrice: v.price, quantity: qty }];
          return { lines, open: openDrawer ? true : s.open };
        }),
      setQty: (variantId, qty) =>
        set((s) => ({ lines: qty <= 0 ? s.lines.filter((l) => l.variantId !== variantId) : s.lines.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(qty, 50) } : l)) })),
      swapVariant: (oldId, v) =>
        set((s) => {
          const old = s.lines.find((l) => l.variantId === oldId);
          if (!old) return s;
          const rest = s.lines.filter((l) => l.variantId !== oldId);
          const dupe = rest.find((l) => l.variantId === v.id);
          if (dupe) return { lines: rest.map((l) => (l.variantId === v.id ? { ...l, quantity: Math.min(l.quantity + old.quantity, 50) } : l)) };
          return { lines: [...rest, { ...old, variantId: v.id, variantName: v.name, unitPrice: v.price }] };
        }),
      remove: (variantId) => set((s) => ({ lines: s.lines.filter((l) => l.variantId !== variantId) })),
      clear: () => set({ lines: [] }),
    }),
    { name: "kivana-cart", partialize: (s) => ({ lines: s.lines }) },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
