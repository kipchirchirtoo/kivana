import { Lock } from "lucide-react";

/** Customer auth shell: soft brand wash, one calm card, a quiet reassurance line. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(185,162,230,0.35),transparent_55%),radial-gradient(ellipse_at_90%_80%,rgba(228,96,143,0.12),transparent_50%)]" />
      <div className="container-page relative flex min-h-[72vh] items-center justify-center py-14 lg:py-20">
        <div className="w-full max-w-[440px] animate-fade-up">
          <div className="rounded-[24px] border border-line bg-white p-7 shadow-float sm:p-10">{children}</div>
          <p className="mt-5 flex items-center justify-center gap-2 text-[12px] text-muted"><Lock className="h-3.5 w-3.5" />Your details are encrypted and never shared.</p>
        </div>
      </div>
    </div>
  );
}
