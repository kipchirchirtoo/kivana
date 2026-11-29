import Link from "next/link";
import { buttonClass } from "@/components/ui/button-styles";

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="eyebrow">404</p><h1 className="mt-3 text-5xl">We couldn't find that page</h1>
      <p className="mt-4 text-muted">It may have moved, or the link might be wrong.</p>
      <Link href="/shop" className={buttonClass({ className: "mt-8" })}>Continue shopping</Link>
    </div>
  );
}
