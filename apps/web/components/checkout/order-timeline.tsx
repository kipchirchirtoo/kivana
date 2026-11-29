import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const FLOW = [["pending", "Order placed"], ["paid", "Paid"], ["processing", "Processing"], ["shipped", "Shipped"], ["delivered", "Delivered"]] as const;
const RANK: Record<string, number> = { pending: 0, awaiting_payment: 0, paid: 1, processing: 2, shipped: 3, delivered: 4 };

export function OrderTimeline({ status }: { status: string }) {
  if (status === "cancelled" || status === "refunded") return <p className="border border-line bg-surface p-4 text-sm">This order was {status}.</p>;
  const at = RANK[status] ?? 0;
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Order progress">
      {FLOW.map(([k, label], i) => (
        <li key={k} className="text-center" aria-current={i === at ? "step" : undefined}>
          <span className={cn("mx-auto flex h-7 w-7 items-center justify-center rounded-full border text-xs", i <= at ? "border-cocoa bg-cocoa text-ivory" : "border-line text-muted")}>{i < at ? <Check className="h-4 w-4" /> : i + 1}</span>
          <span className={cn("mt-2 block text-[11px] tracking-[0.02em]", i <= at ? "text-cocoa" : "text-muted")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}
