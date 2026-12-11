import { FlaskConical } from "lucide-react";
import { useTranslations } from "next-intl";
import { AgentConsole } from "@/components/agent/agent-console";
import { Badge } from "@/components/ui/badge";

// Mientras el origen sea el mock del backend, la consola lo dice: los pagos son simulados.
const isDemo = process.env.NEXT_PUBLIC_DATA_SOURCE !== "onchain";

export default function AgentConsolePage() {
  const t = useTranslations("Agent");
  const tPages = useTranslations("Pages");
  const tDashboard = useTranslations("Dashboard");

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-6" aria-labelledby="agent-title">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 id="agent-title" className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10">
            {tPages("agent.title")}
          </h1>
          {isDemo ? (
            <Badge variant="outline" className="h-6 gap-1.5 px-2.5 text-muted-foreground">
              <FlaskConical aria-hidden="true" />
              {tDashboard("demoData")}
            </Badge>
          ) : null}
        </div>
        <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t("subtitle")}</p>
        {isDemo ? <p className="text-xs text-muted-foreground">{tDashboard("demoDataHint")}</p> : null}
      </header>
      <AgentConsole />
    </section>
  );
}
