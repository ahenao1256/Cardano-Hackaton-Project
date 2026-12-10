import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

// Crédito del equipo que construyó AgentVault.
export function TeamCredit({ className }: { className?: string }) {
  const t = useTranslations("Brand");

  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {t.rich("team", {
        name: (chunks) => <span className="font-medium text-foreground">{chunks}</span>,
      })}
    </p>
  );
}
