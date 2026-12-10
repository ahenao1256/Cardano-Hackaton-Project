import { CircleAlert, CircleCheck, ShieldX, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_STATUS, type PaymentStatus } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<PaymentStatus, { icon: LucideIcon; className: string }> = {
  [PAYMENT_STATUS.approved]: {
    icon: CircleCheck,
    className: "border-success/40 bg-success/10 text-success",
  },
  [PAYMENT_STATUS.blocked]: {
    icon: ShieldX,
    className: "border-destructive-soft/40 bg-destructive-soft/10 text-destructive-soft",
  },
  [PAYMENT_STATUS.error]: {
    icon: CircleAlert,
    className: "border-border bg-muted text-muted-foreground",
  },
};

// El estado nunca va solo con color: ícono Lucide + texto.
export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const t = useTranslations("Dashboard.status");
  const { icon: Icon, className } = STATUS_STYLE[status];

  return (
    <Badge variant="outline" className={cn("h-6 gap-1.5 px-2.5", className)}>
      <Icon aria-hidden="true" />
      {t(status)}
    </Badge>
  );
}
