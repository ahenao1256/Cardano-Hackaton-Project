import { useTranslations } from "next-intl";
import { VaultDashboard } from "@/components/dashboard/vault-dashboard";
import { ExecutionModeBadge, ExecutionModeHint } from "@/components/data/execution-mode-badge";
import { OwnedVaults } from "@/components/vault/owned-vaults";

// La etiqueta del modo (en vivo o simulación) la decide el backend, no una variable del front.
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
          <ExecutionModeBadge />
        </div>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
        <ExecutionModeHint />
      </header>
      <VaultDashboard />
      <OwnedVaults />
    </section>
  );
}
