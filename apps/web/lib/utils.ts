import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export { formatKES } from "@kivana/shared";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const newIdempotencyKey = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "-";
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-KE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";

export const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pending", awaiting_payment: "Awaiting payment", paid: "Paid", processing: "Processing", shipped: "Shipped",
  delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded", initiated: "Initiated", succeeded: "Succeeded", failed: "Failed",
};
