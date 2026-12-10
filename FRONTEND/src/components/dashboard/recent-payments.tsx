"use client";

import { ArrowRight, Receipt } from "lucide-react";
import { useFormatter, useLocale, useNow, useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { displayDestination, latestLogs, shortenHash } from "@/lib/data/display";
import { formatTada } from "@/lib/data/quota";
import { PAYMENT_STATUS, type AgentLog } from "@/lib/data/types";
import { PaymentStatusBadge } from "./payment-status-badge";

const NOW_REFRESH_MS = 10_000;

type RecentPaymentsProps = {
  logs: AgentLog[];
  /** Contenido alternativo (carga o error) en lugar de la lista. */
  fallback?: React.ReactNode;
};

export function RecentPayments({ logs, fallback }: RecentPaymentsProps) {
  const t = useTranslations("Dashboard");
  const latest = latestLogs(logs);

  return (
    <Card className="gap-4 rounded-xl [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-lg leading-7 font-semibold">{t("paymentsTitle")}</CardTitle>
          <CardDescription className="text-muted-foreground">{t("paymentsDescription")}</CardDescription>
        </div>
        <Link
          href="/app/history"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary-soft transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("viewAll")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </CardHeader>
      <CardContent>
        {fallback ?? (latest.length === 0 ? <EmptyPayments /> : <PaymentList logs={latest} />)}
      </CardContent>
    </Card>
  );
}

function PaymentList({ logs }: { logs: AgentLog[] }) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: NOW_REFRESH_MS });

  return (
    <ul className="flex flex-col divide-y divide-border">
      {logs.map((log) => {
        const date = new Date(log.timestamp);
        const validDate = !Number.isNaN(date.getTime());
        return (
          <li
            key={log.id}
            className="flex animate-in flex-col gap-2 py-3 duration-200 fade-in-0 first:pt-0 last:pb-0 motion-reduce:animate-none sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <PaymentStatusBadge status={log.status} />
                <span className="min-w-0 text-sm font-medium">{log.step}</span>
              </div>
              <p className="min-w-0 text-sm break-words text-muted-foreground sm:truncate">
                {log.destination
                  ? t("toDestination", { destination: displayDestination(log.destination) })
                  : t("noDestination")}
                <span aria-hidden="true"> · </span>
                {log.txHash ? (
                  <>
                    <span className="font-mono">{shortenHash(log.txHash)}</span>
                    {log.simulated ? ` (${t("simulatedTx")})` : null}
                  </>
                ) : (
                  t("noTx")
                )}
              </p>
              {log.status !== PAYMENT_STATUS.approved && log.validatorMessage ? (
                <p
                  className={
                    log.status === PAYMENT_STATUS.blocked
                      ? "font-mono text-xs break-words text-destructive-soft"
                      : "font-mono text-xs break-words text-muted-foreground"
                  }
                >
                  {log.validatorMessage}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-baseline justify-between gap-3 sm:flex-col sm:items-end sm:gap-1">
              <span className="font-mono text-sm font-medium tabular-nums">
                {formatTada(log.amount, locale)} <span className="text-muted-foreground">{t("unit")}</span>
              </span>
              {validDate ? (
                <time dateTime={log.timestamp} className="text-xs text-muted-foreground" title={format.dateTime(date, { dateStyle: "medium", timeStyle: "medium" })}>
                  {format.relativeTime(date, now)}
                </time>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function EmptyPayments() {
  const t = useTranslations("Dashboard");

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-10 text-center">
      <Receipt aria-hidden="true" className="size-6 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <p className="font-medium">{t("paymentsEmptyTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("paymentsEmptyDescription")}</p>
      </div>
      <Link
        href="/app/agent"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary-soft transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("openConsole")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
