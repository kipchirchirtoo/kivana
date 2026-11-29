"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Boxes, FileText, LayoutDashboard, Menu, ShieldCheck, Store, MessageSquare, Package, Percent, Settings, ShoppingBag, Tags, Truck, Users, X } from "lucide-react";
import { useMe } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/primitives";
import { StaffSignIn } from "@/components/auth/staff-sign-in";
import { IdleGuard } from "@/components/auth/idle-guard";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/orders", label: "Orders", icon: ShoppingBag },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/categories", label: "Categories", icon: Tags },
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/discounts", label: "Discounts", icon: Percent },
  { href: "/admin/shipping", label: "Shipping", icon: Truck },
  { href: "/admin/content", label: "Content", icon: FileText },
  { href: "/admin/reviews", label: "Reviews", icon: MessageSquare },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/staff", label: "Staff & POS access", icon: ShieldCheck },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  if (isLoading) return <div className="p-10"><Skeleton className="h-96" /></div>;
  if (!me || (me.isStaff && me.mfaRequired && me.aal !== "aal2")) return <StaffSignIn area="admin" />;
  // UX only: the API independently enforces admin access on every /api/admin route.
  if (!me.isAdmin) return <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center"><h1 className="text-4xl">Access restricted</h1><p className="mt-3 text-muted">This area is for Kivana administrators.</p><Link href="/" className="link-underline mt-6">Back to the store</Link></div>;

  const Nav = (
    <nav aria-label="Admin" className="flex flex-col gap-0.5 p-3">
      {NAV.map(({ href, label, icon: I }) => {
        const active = href === "/admin" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 px-3 py-2.5 text-sm", active ? "bg-cocoa text-ivory" : "text-cocoa hover:bg-surface")}><I className="h-4 w-4" />{label}</Link>;
      })}
    </nav>
  );
  return (
    <div className="min-h-screen bg-[#f6f2fa] lg:grid lg:grid-cols-[230px_1fr]">
      <aside className="sticky top-0 hidden h-screen overflow-y-auto border-r border-line bg-ivory lg:block">
        <div className="border-b border-line p-5">{/* eslint-disable-next-line @next/next/no-img-element */}<Link href="/admin"><img src="/logo.png" alt="Kivana Skincare" className="h-12 w-auto" /></Link><p className="eyebrow mt-1">Admin</p></div>
        {Nav}
        <div className="space-y-2 p-5"><Link href="/pos" className="flex items-center gap-2 text-xs font-medium text-brand-deep"><Store className="h-4 w-4" />Open the till (POS) ↗</Link><Link href="/" className="link-underline block text-xs">View storefront ↗</Link></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-ivory px-4 py-3 lg:hidden">
          <span className="font-serif text-lg tracking-[0.02em] text-cocoa">KIVANA ADMIN</span>
          <button aria-label="Toggle menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </header>
        {open && <div className="border-b border-line bg-ivory lg:hidden">{Nav}</div>}
        <div className="mx-auto max-w-[1200px] p-4 sm:p-8">{children}</div>
        {me.idleMinutes ? <IdleGuard idleMinutes={me.idleMinutes} /> : null}
      </div>
    </div>
  );
}
