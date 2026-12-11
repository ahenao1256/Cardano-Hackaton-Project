import { ArrowLeft, Bot, Download, FileText, Hourglass, ShieldCheck, Sparkles, Store, Users, Wallet, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

export const COMING_SOON_PAGE = {
  agents: "agents",
  reports: "reports",
  marketplace: "marketplace",
} as const;

export type ComingSoonPage = (typeof COMING_SOON_PAGE)[keyof typeof COMING_SOON_PAGE];

const PAGE_ICON: Record<ComingSoonPage, LucideIcon> = {
  [COMING_SOON_PAGE.agents]: Users,
  [COMING_SOON_PAGE.reports]: FileText,
  [COMING_SOON_PAGE.marketplace]: Store,
};

const FEATURE_KEYS = ["one", "two", "three"] as const;

// Pantalla "en construcción" compartida: qué hará la sección, una maqueta ligera y el camino de vuelta.
export function ComingSoon({ page }: { page: ComingSoonPage }) {
  const t = useTranslations("ComingSoon");
  const Icon = PAGE_ICON[page];
  const titleId = `coming-soon-${page}`;

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6" aria-labelledby={titleId}>
      <Card className="gap-0 overflow-hidden rounded-xl py-0">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="flex flex-col gap-5 p-6 md:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <span className="border-iridescent inline-flex size-11 items-center justify-center rounded-xl border border-transparent [--iridescent-fill:var(--popover)]">
                <Icon aria-hidden="true" className="size-5 text-primary-soft" />
              </span>
              <Badge variant="outline" className="h-6 gap-1.5 px-2.5 text-muted-foreground">
                <Hourglass aria-hidden="true" />
                {t("badge")}
              </Badge>
            </div>
            <div className="flex flex-col gap-3">
              <h1 id={titleId} className="text-2xl leading-8 font-semibold tracking-tight md:text-3xl md:leading-10">
                {t(`${page}.title`)}
              </h1>
              <p className="max-w-prose text-sm text-muted-foreground md:text-base">{t(`${page}.description`)}</p>
            </div>
            <ul className="flex flex-col gap-2 text-sm">
              {FEATURE_KEYS.map((key) => (
                <li key={key} className="flex items-start gap-2">
                  <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-soft" />
                  <span>{t(`${page}.features.${key}`)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <Button asChild>
                <Link href="/app">
                  <ArrowLeft aria-hidden="true" />
                  {t("backToDashboard")}
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/app/agent">
                  <Bot aria-hidden="true" />
                  {t("openConsole")}
                </Link>
              </Button>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="relative flex items-center justify-center border-t border-border bg-popover/30 p-6 md:p-8 lg:border-t-0 lg:border-l"
          >
            <Preview page={page} />
          </div>
        </div>
      </Card>
    </section>
  );
}

// Maquetas decorativas (aria-hidden): siluetas en tonos neutros, sin verde, ámbar ni rojo.
function Preview({ page }: { page: ComingSoonPage }) {
  if (page === COMING_SOON_PAGE.agents) return <AgentsPreview />;
  if (page === COMING_SOON_PAGE.reports) return <ReportsPreview />;
  return <MarketplacePreview />;
}

function Bar({ className }: { className: string }) {
  return <span className={`block h-2 rounded-full bg-muted-foreground/20 ${className}`} />;
}

function AgentsPreview() {
  return (
    <div className="flex w-full max-w-xs flex-col gap-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-3"
          style={{ opacity: 1 - index * 0.25 }}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/15">
            <Bot className="size-4 text-primary-soft" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Bar className="w-2/3" />
            <span className="block h-1.5 w-full overflow-hidden rounded-full bg-muted-foreground/15">
              <span className="block h-full rounded-full bg-primary-soft/60" style={{ width: `${70 - index * 20}%` }} />
            </span>
          </div>
          <Wallet className="size-4 shrink-0 text-muted-foreground" />
        </div>
      ))}
    </div>
  );
}

function ReportsPreview() {
  return (
    <div className="flex w-full max-w-xs flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <Bar className="w-24" />
        <ShieldCheck className="size-4 text-primary-soft" />
      </div>
      <div className="flex flex-col gap-2 border-y border-border py-3">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <Bar className="w-10" />
            <Bar className="flex-1" />
            <Bar className="w-8" />
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        {["CSV", "PDF"].map((format) => (
          <span
            key={format}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 font-mono text-xs text-muted-foreground"
          >
            <Download className="size-3" />
            {format}
          </span>
        ))}
      </div>
    </div>
  );
}

function MarketplacePreview() {
  return (
    <div className="grid w-full max-w-xs grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary/15">
            <Store className="size-3.5 text-primary-soft" />
          </span>
          <Bar className="w-3/4" />
          <span className="self-start rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            x402 · {(index + 1) * 0.5} tADA
          </span>
        </div>
      ))}
    </div>
  );
}
