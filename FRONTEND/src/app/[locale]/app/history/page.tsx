import { useTranslations } from "next-intl";
import { ExecutionModeBadge } from "@/components/data/execution-mode-badge";
import { HistoryView } from "@/components/history/history-view";

// Historial de la bóveda demo: cada intento de pago del agente, con su hash y el mensaje del validador.
export default function HistoryPage() {
  const t = useTranslations("History");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-labelledby="history-title">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="history-title" className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10">
            {t("title")}
          </h1>
          <ExecutionModeBadge />
        </div>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
      </header>
      <HistoryView />
    </section>
  );
}
