import { Badge } from "@/components/ui/primitives";
import { STATUS_LABEL } from "@/lib/utils";

const TONE: Record<string, "default" | "dark" | "green" | "amber" | "red" | "blue"> = {
  pending: "amber", awaiting_payment: "amber", initiated: "amber", paid: "green", succeeded: "green", processing: "blue", shipped: "blue",
  delivered: "green", cancelled: "red", failed: "red", refunded: "default",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={TONE[status] ?? "default"}>{STATUS_LABEL[status] ?? status}</Badge>;
