"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/primitives";

const LINKS = [
  { href: "/account", label: "Profile" }, { href: "/account/orders", label: "Orders" }, { href: "/account/addresses", label: "Addresses" },
  { href: "/account/wishlist", label: "Wishlist" }, { href: "/account/security", label: "Password" },
];

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const path = usePathname();
  const qc = useQueryClient();
  useEffect(() => { if (!isLoading && !me) router.replace(`/account/login?next=${encodeURIComponent(path)}`); }, [isLoading, me, router, path]);
  if (isLoading || !me) return <div className="container-page py-16"><Skeleton className="h-72 w-full" /></div>;
  return (
    <div className="container-page py-12 lg:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">My account</p><h1 className="mt-2 text-4xl lg:text-5xl">Hello, {me.fullName?.split(" ")[0] ?? "there"}</h1></div>
        <div className="flex gap-5 text-sm">
          {me.isAdmin && <Link href="/admin" className="link-underline">Admin dashboard</Link>}
          <button className="link-underline" onClick={async () => { await api("/auth/logout", { method: "POST" }); qc.clear(); router.push("/"); router.refresh(); }}>Sign out</button>
        </div>
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[200px_1fr]">
        <nav aria-label="Account" className="flex gap-1 overflow-x-auto lg:flex-col">
          {LINKS.map((l) => <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined} className={cn("whitespace-nowrap border-b-2 px-1 py-2.5 text-sm tracking-[0.02em] lg:border-b-0 lg:border-l-2 lg:pl-4", path === l.href ? "border-cocoa text-cocoa" : "border-transparent text-muted hover:text-cocoa")}>{l.label}</Link>)}
        </nav>
        <div>{children}</div>
      </div>
    </div>
  );
}
