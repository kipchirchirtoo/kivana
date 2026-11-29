"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, ShoppingBag, User, X } from "lucide-react";
import { api, qs } from "@/lib/api";
import { cartCount, useCart } from "@/stores/cart";
import { Dialog, DialogContent } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/shop", label: "Shop" },
  { href: "/shop?category=body-butters", label: "Body Butters" },
  { href: "/shop?category=body-scrubs", label: "Body Scrubs" },
  { href: "/shop?category=cleansers", label: "Cleansers" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact" },
];
const MENU = [{ href: "/", label: "Home" }, ...NAV, { href: "/account", label: "Account" }, { href: "/track-order", label: "Track order" }, { href: "/faqs", label: "FAQs" }];

function SearchPanel({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(q.trim()), 200); return () => clearTimeout(t); }, [q]);
  const { data } = useQuery({
    queryKey: ["suggest", debounced], enabled: debounced.length > 1,
    queryFn: async () => (await api<{ id: string; name: string; slug: string; image: string | null }[]>(`/products/suggest${qs({ q: debounced })}`)).data,
  });
  const go = () => { if (q.trim()) { router.push(`/shop${qs({ q: q.trim() })}`); onDone(); } };
  return (
    <div className="p-5">
      <form onSubmit={(e) => { e.preventDefault(); go(); }} role="search" className="flex h-12 items-center gap-3 rounded-full bg-white px-5 shadow-shallow">
        <Search className="h-4 w-4 text-muted" aria-hidden />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search body butters, scrubs, cleansers…" aria-label="Search products"
          className="w-full bg-transparent text-[15px] outline-none placeholder:text-caramel" />
      </form>
      <ul className="mt-3 space-y-0.5 px-2" aria-live="polite">
        {data?.map((p) => <li key={p.id}><Link href={`/product/${p.slug}`} onClick={onDone} className="block py-2 font-serif text-xl font-light hover:opacity-70">{p.name}</Link></li>)}
        {debounced.length > 1 && data && data.length === 0 && <li className="py-2 text-sm text-muted">No products match “{debounced}”.</li>}
      </ul>
    </div>
  );
}

/** Phia-style header: 69px, wordmark left, quiet links, pill actions + hamburger right. */
export function Header({ brand, logoUrl }: { brand: string; logoUrl?: string | null }) {
  const pathname = usePathname();
  const lines = useCart((s) => s.lines);
  const setOpen = useCart((s) => s.setOpen);
  const [mounted, setMounted] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      if (y > 240 && y > last + 6) setHidden(true); else if (y < last - 6 || y < 240) setHidden(false);
      last = y;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setMenu(false), [pathname]);
  const count = mounted ? cartCount(lines) : 0;

  return (
    <div className={cn("sticky top-0 z-[1001] transition-transform duration-500 ease-phia", hidden && !menu && !search && "-translate-y-full")}>
      <header aria-label="Main header" role="banner" className={cn("transition-[background-color,box-shadow,backdrop-filter] duration-500", scrolled ? "bg-ivory/85 shadow-[0_1px_0_rgba(43,36,51,0.06)] backdrop-blur-md" : "bg-transparent")}>
        <div className="mx-auto flex h-[69px] w-full max-w-[1440px] items-center justify-between px-4 md:px-6">
          <Link href="/" aria-label={`${brand} home`} className="flex h-full items-center transition-opacity duration-200 hover:opacity-70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoUrl || "/logo.png"} alt={brand} width={916} height={418} className="h-[46px] w-auto md:h-[52px]" />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={cn("font-sans text-[12px] font-medium tracking-[0.24px] text-cocoa transition-opacity duration-200 hover:opacity-60", n.href !== "/" && !n.href.includes("?") && pathname.startsWith(n.href) && "underline underline-offset-8")}>{n.label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <button aria-label="Search" onClick={() => setSearch(true)} className="flex h-11 w-11 items-center justify-center transition-opacity hover:opacity-60"><Search className="h-[18px] w-[18px]" /></button>
            <Link href="/account" aria-label="Account" className="hidden h-11 w-11 items-center justify-center transition-opacity hover:opacity-60 sm:flex"><User className="h-[18px] w-[18px]" /></Link>
            <button aria-label={`Shopping bag, ${count} items`} onClick={() => setOpen(true)} className="flex h-11 items-center justify-center gap-2 rounded-full bg-brand px-[18px] font-sans text-[12px] font-medium tracking-[0.24px] text-white transition-opacity duration-200 hover:opacity-85">
              <ShoppingBag className="h-4 w-4" /><span>Bag</span>{count > 0 && <><span aria-hidden className="opacity-30">|</span><span>{count}</span></>}
            </button>
            <button aria-controls="mobile-menu" aria-expanded={menu} aria-label="Open menu" onClick={() => setMenu(true)} className="flex h-10 w-11 flex-col items-center justify-center gap-[5px] transition-opacity duration-200 hover:opacity-70 lg:hidden">
              <span aria-hidden className="block h-0.5 w-6 rounded bg-current" /><span aria-hidden className="block h-0.5 w-6 rounded bg-current" /><span aria-hidden className="block h-0.5 w-6 rounded bg-current" />
            </button>
          </div>
        </div>
      </header>

      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent side="right" title="Menu">
          <div id="mobile-menu" className="flex h-full flex-col bg-ivory p-6">
            <div className="flex items-center justify-between">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={logoUrl || "/logo.png"} alt={brand} className="h-12 w-auto" /><button aria-label="Close menu" onClick={() => setMenu(false)}><X className="h-6 w-6" /></button></div>
            <nav className="mt-10 flex flex-col" aria-label="Mobile">
              {MENU.map((n) => <Link key={n.label} href={n.href} className="py-3 font-serif text-[32px] font-light leading-tight text-cocoa transition-opacity hover:opacity-60">{n.label}</Link>)}
            </nav>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={search} onOpenChange={setSearch}>
        <DialogContent title="Search products" className="left-1/2 top-24 w-[min(640px,94vw)] -translate-x-1/2 rounded-[24px]">
          <SearchPanel onDone={() => setSearch(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
