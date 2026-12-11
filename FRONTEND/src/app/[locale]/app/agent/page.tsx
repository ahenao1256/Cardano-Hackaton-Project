import { useTranslations } from "next-intl";
import { AgentConsole } from "@/components/agent/agent-console";
import { ExecutionModeBadge, ExecutionModeHint } from "@/components/data/execution-mode-badge";

// La etiqueta del modo (en vivo o simulación) la decide el backend, no una variable del front.
export default function AgentConsolePage() {
  const t = useTranslations("Agent");
  const tPages = useTranslations("Pages");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-labelledby="agent-title">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="agent-title" className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10">
            {tPages("agent.title")}
          </h1>
          <ExecutionModeBadge />
        </div>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
        <ExecutionModeHint />
      </header>
      <AgentConsole />
    </section>
  );
}
