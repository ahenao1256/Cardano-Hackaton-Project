import { FlaskConical } from "lucide-react";
import { useTranslations } from "next-intl";
import { VaultDashboard } from "@/components/dashboard/vault-dashboard";
import { Badge } from "@/components/ui/badge";
import { OwnedVaults } from "@/components/vault/owned-vaults";

// Mientras el origen sea el mock del backend, el panel lo dice: los pagos son simulados.
const isDemo = process.env.NEXT_PUBLIC_DATA_SOURCE !== "onchain";

export default function DashboardPage() {
  const t = useTranslations("Dashboard");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-labelledby="dashboard-title">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1
            id="dashboard-title"
            className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10"
          >
            {t("title")}
          </h1>
          {isDemo ? (
            <Badge variant="outline" className="h-6 gap-1.5 px-2.5 text-muted-foreground">
              <FlaskConical aria-hidden="true" />
              {t("demoData")}
            </Badge>
          ) : null}
        </div>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
        {isDemo ? <p className="text-xs text-muted-foreground">{t("demoDataHint")}</p> : null}
      </header>
      <VaultDashboard />
      <OwnedVaults />
    </section>
  );
}
