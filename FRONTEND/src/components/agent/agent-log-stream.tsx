"use client";

import { ArrowRight, ScrollText } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { PaymentStatusBadge } from "@/components/dashboard/payment-status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { displayDestination, shortenHash } from "@/lib/data/display";
import { formatTada } from "@/lib/data/quota";
import { PAYMENT_STATUS, type AgentLog } from "@/lib/data/types";
import { cn } from "@/lib/utils";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

// Registro de la sesión: los intentos de pago de cada ejecución, lo más nuevo arriba.
export function AgentLogStream({ logs }: { logs: AgentLog[] }) {
  const t = useTranslations("Agent");

  return (
    <Card className="gap-4 rounded-xl [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-lg leading-7 font-semibold">
            <h2>{t("logsTitle")}</h2>
          </CardTitle>
          <CardDescription className="text-muted-foreground">{t("logsDescription")}</CardDescription>
        </div>
        <Link
          href="/app/history"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary-soft transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {t("viewHistory")}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
            <ScrollText aria-hidden="true" className="size-6 text-muted-foreground" />
            <p className="max-w-sm text-sm text-muted-foreground">{t("logsEmpty")}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {logs.map((log) => (
                <LogRow key={log.id} log={log} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function LogRow({ log }: { log: AgentLog }) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();
  const format = useFormatter();
  const reduceMotion = useReducedMotion() ?? false;
  const date = new Date(log.timestamp);
  const validDate = !Number.isNaN(date.getTime());
  const blocked = log.status === PAYMENT_STATUS.blocked;

  return (
    <motion.li
      layout={reduceMotion ? false : "position"}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      className={cn(
        "flex flex-col gap-2 rounded-lg border bg-popover/40 px-3 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-4",
        blocked ? "border-destructive-soft/40" : "border-border",
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <PaymentStatusBadge status={log.status} />
          <span className="min-w-0 text-sm font-medium break-words">{log.step}</span>
        </div>
        <p className="min-w-0 text-sm break-words text-muted-foreground">
          {log.destination
            ? t("toDestination", { destination: displayDestination(log.destination) })
            : t("noDestination")}
          <span aria-hidden="true"> · </span>
          {log.txHash ? (
            <>
              {/* Hash del mock: texto, nunca enlace a Cardanoscan. */}
              <span className="font-mono">{shortenHash(log.txHash)}</span>
              {log.simulated ? ` (${t("simulatedTx")})` : null}
            </>
          ) : (
            t("noTx")
          )}
        </p>
        {log.validatorMessage ? (
          <p
            className={cn(
              "font-mono text-xs break-words",
              blocked ? "text-destructive-soft" : "text-muted-foreground",
            )}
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
          <time dateTime={log.timestamp} className="font-mono text-xs text-muted-foreground tabular-nums">
            {format.dateTime(date, { timeStyle: "medium" })}
          </time>
        ) : null}
      </div>
    </motion.li>
  );
}
