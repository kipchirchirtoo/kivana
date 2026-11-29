"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, LogOut, Receipt, ShoppingCart } from "lucide-react";
import { api } from "@/lib/api";
import { useMe } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { Button, Skeleton } from "@/components/ui/primitives";
import { StaffSignIn } from "@/components/auth/staff-sign-in";
import { IdleGuard } from "@/components/auth/idle-guard";
import { PosSecurity } from "@/components/pos/pos-security";
import { usePosLock } from "@/stores/pos-lock";

export default function PosLayout({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const path = usePathname();
  const qc = useQueryClient();
  const lock = usePosLock((s) => s.lock);
  if (isLoading) return <div className="p-10"><Skeleton className="h-96" /></div>;
  if (!me || (me.isStaff && me.mfaRequired && me.aal !== "aal2")) return <StaffSignIn area="pos" />;
  // UX only: the API independently enforces staff access on every /api/pos route.
  if (!me.isStaff) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-4xl">Access restricted</h1>
        <p className="mt-3 text-muted">This till is for Kivana staff. Ask an administrator to give your account cashier access.</p>
        <Button variant="outline" className="mt-6" onClick={async () => { await api("/auth/logout", { method: "POST" }); qc.invalidateQueries({ queryKey: ["me"] }); }}>Sign out</Button>
      </div>
    );
  }
  const tabs = [{ href: "/pos", label: "Sell", icon: ShoppingCart }, { href: "/pos/sales", label: "Today's sales", icon: Receipt }];
  return (
    <div className="flex h-[100dvh] flex-col bg-[#f6f2fa]">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-white px-3 sm:px-5">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Kivana" className="h-9 w-auto" />
          <nav className="flex gap-1">
            {tabs.map(({ href, label, icon: I }) => (
              <Link key={href} href={href} className={cn("flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium", path === href ? "bg-brand text-white" : "text-cocoa hover:bg-surface")}><I className="h-4 w-4" />{label}</Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-[13px]">
          <span className="hidden text-muted sm:inline">{me.fullName ?? me.email}</span>
          {me.isAdmin && <Link href="/admin" className="link-underline hidden sm:inline">Admin</Link>}
          {me.hasPin && <button aria-label="Lock till" title="Lock till" className="flex h-9 items-center gap-2 rounded-full px-3 hover:bg-surface" onClick={lock}><Lock className="h-4 w-4" /><span className="hidden sm:inline">Lock</span></button>}
          <button aria-label="Sign out" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface"
            onClick={async () => { await api("/auth/logout", { method: "POST" }); qc.invalidateQueries({ queryKey: ["me"] }); }}><LogOut className="h-4 w-4" /></button>
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
      {me.idleMinutes ? <IdleGuard idleMinutes={me.idleMinutes} /> : null}
      <PosSecurity />
    </div>
  );
}
