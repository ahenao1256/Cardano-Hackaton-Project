"use client";

import { useFormatter, useTranslations } from "next-intl";
import { PaymentStatusBadge } from "@/components/dashboard/payment-status-badge";
import { TxHash } from "@/components/data/tx-hash";
import { Card } from "@/components/ui/card";
import { displayDestination } from "@/lib/data/display";
import { formatTada } from "@/lib/data/quota";
import { PAYMENT_STATUS, type AgentLog } from "@/lib/data/types";
import { cn } from "@/lib/utils";

type RowsProps = { logs: AgentLog[]; locale: string };

// Tabla de escritorio (desde lg). Debajo de lg se usan las tarjetas apiladas.
export function HistoryTable({ logs, locale }: RowsProps) {
  const t = useTranslations("History");

  return (
    <Card className="hidden gap-0 overflow-hidden rounded-xl py-0 lg:flex">
      <table className="w-full table-fixed border-collapse text-sm">
        <caption className="sr-only">{t("caption")}</caption>
        <colgroup>
          <col className="w-[15%]" />
          <col className="w-[19%]" />
          <col className="w-[11%]" />
          <col className="w-[16%]" />
          <col className="w-[15%]" />
          <col />
        </colgroup>
        <thead className="border-b border-border bg-popover/40">
          <tr className="text-left text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            <th scope="col" className="px-4 py-3 font-medium">{t("columns.date")}</th>
            <th scope="col" className="px-4 py-3 font-medium">{t("columns.status")}</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">{t("columns.amount")}</th>
            <th scope="col" className="px-4 py-3 font-medium">{t("columns.destination")}</th>
            <th scope="col" className="px-4 py-3 font-medium">{t("columns.tx")}</th>
            <th scope="col" className="px-4 py-3 font-medium">{t("columns.message")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {logs.map((log) => (
            <tr
              key={log.id}
              className={cn(
                "align-top transition-colors duration-200 hover:bg-popover/40",
                log.status === PAYMENT_STATUS.blocked && "bg-destructive-soft/[0.03]",
              )}
            >
              <td className="px-4 py-3">
                <LogDate timestamp={log.timestamp} />
              </td>
              <td className="px-4 py-3">
                <PaymentStatusBadge status={log.status} />
              </td>
              <td className="px-4 py-3 text-right">
                <Amount amount={log.amount} locale={locale} />
              </td>
              <td className="px-4 py-3 font-mono text-xs break-all" title={log.destination || undefined}>
                <Destination destination={log.destination} />
              </td>
              <td className="px-4 py-3 text-xs break-all text-muted-foreground">
                <TxHash log={log} />
              </td>
              <td className="px-4 py-3">
                <ValidatorMessage log={log} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

// Móvil y tablet: cada log es una tarjeta, sin scroll horizontal.
export function HistoryCards({ logs, locale }: RowsProps) {
  const t = useTranslations("History");

  return (
    <ul className="flex flex-col gap-2 lg:hidden" aria-label={t("caption")}>
      {logs.map((log) => (
        <li
          key={log.id}
          className={cn(
            "flex flex-col gap-2 rounded-xl border bg-card px-4 py-3",
            log.status === PAYMENT_STATUS.blocked ? "border-destructive-soft/40" : "border-border",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PaymentStatusBadge status={log.status} />
            <Amount amount={log.amount} locale={locale} />
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t("columns.date")}</dt>
            <dd className="min-w-0">
              <LogDate timestamp={log.timestamp} />
            </dd>
            <dt className="text-muted-foreground">{t("columns.destination")}</dt>
            <dd className="min-w-0 font-mono text-xs leading-5 break-all">
              <Destination destination={log.destination} />
            </dd>
            <dt className="text-muted-foreground">{t("columns.tx")}</dt>
            <dd className="min-w-0 text-xs leading-5 break-all text-muted-foreground">
              <TxHash log={log} />
            </dd>
          </dl>
          <ValidatorMessage log={log} />
        </li>
      ))}
    </ul>
  );
}

function LogDate({ timestamp }: { timestamp: string }) {
  const format = useFormatter();
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return <span className="text-muted-foreground">—</span>;

  return (
    <time dateTime={timestamp} className="font-mono text-xs text-muted-foreground tabular-nums">
      {format.dateTime(date, { dateStyle: "medium", timeStyle: "medium" })}
    </time>
  );
}

function Amount({ amount, locale }: { amount: number; locale: string }) {
  const t = useTranslations("Dashboard");
  return (
    <span className="font-mono text-sm font-medium whitespace-nowrap tabular-nums">
      {formatTada(amount, locale)} <span className="text-muted-foreground">{t("unit")}</span>
    </span>
  );
}

function Destination({ destination }: { destination: string }) {
  const t = useTranslations("Dashboard");
  if (!destination) return <span className="font-sans text-muted-foreground">{t("noDestination")}</span>;
  return <>{displayDestination(destination)}</>;
}

function ValidatorMessage({ log }: { log: AgentLog }) {
  const t = useTranslations("History");
  if (!log.validatorMessage) return <span className="text-xs text-muted-foreground">{t("noMessage")}</span>;

  return (
    <p
      className={cn(
        "font-mono text-xs break-words",
        log.status === PAYMENT_STATUS.blocked ? "text-destructive-soft" : "text-muted-foreground",
      )}
    >
      {log.validatorMessage}
    </p>
  );
}
