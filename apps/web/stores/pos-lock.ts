"use client";
import { create } from "zustand";

const KEY = "kivana-pos-locked";
const read = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };
const write = (v: boolean) => { try { v ? sessionStorage.setItem(KEY, "1") : sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } };

/** Till screen lock. Persisted for the tab so a refresh can't bypass it. The basket underneath is kept. */
export const usePosLock = create<{ locked: boolean; hydrate: () => void; lock: () => void; unlock: () => void }>((set) => ({
  locked: false,
  hydrate: () => set({ locked: read() }),
  lock: () => { write(true); set({ locked: true }); },
  unlock: () => { write(false); set({ locked: false }); },
}));
