"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface PosLine { variantId: string; name: string; variantName: string; sku: string; unitPrice: number; quantity: number; stock: number }

interface PosCart {
  lines: PosLine[];
  discountCode: string;
  customerName: string;
  customerPhone: string;
  add: (l: Omit<PosLine, "quantity">) => void;
  setQty: (variantId: string, qty: number) => void;
  setDiscount: (c: string) => void;
  setCustomer: (name: string, phone: string) => void;
  clear: () => void;
}

/** The till's working basket. Persisted so an accidental refresh never loses a sale in progress. Display only; the API prices the sale. */
export const usePosCart = create<PosCart>()(
  persist(
    (set) => ({
      lines: [], discountCode: "", customerName: "", customerPhone: "",
      add: (l) => set((s) => {
        const e = s.lines.find((x) => x.variantId === l.variantId);
        if (e) return { lines: s.lines.map((x) => (x.variantId === l.variantId ? { ...x, stock: l.stock, quantity: Math.min(x.quantity + 1, Math.max(l.stock, 1)) } : x)) };
        return { lines: [...s.lines, { ...l, quantity: 1 }] };
      }),
      setQty: (id, qty) => set((s) => ({ lines: qty <= 0 ? s.lines.filter((x) => x.variantId !== id) : s.lines.map((x) => (x.variantId === id ? { ...x, quantity: Math.min(qty, Math.max(x.stock, 1)) } : x)) })),
      setDiscount: (discountCode) => set({ discountCode }),
      setCustomer: (customerName, customerPhone) => set({ customerName, customerPhone }),
      clear: () => set({ lines: [], discountCode: "", customerName: "", customerPhone: "" }),
    }),
    { name: "kivana-pos-cart" },
  ),
);
