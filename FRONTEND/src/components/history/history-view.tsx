"use client";

import { ArrowRight, FilterX, Loader2, RotateCw, ScrollText, Search, ServerCrash, WifiOff } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useLocale, useNow, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { DATA_ERROR, isDataSourceError } from "@/lib/data/errors";
import {
  countByStatus,
  DATE_RANGE,
  DEFAULT_HISTORY_FILTERS,
  filterLogs,
  hasActiveFilters,
  STATUS_FILTER,
  type DateRange,
  type HistoryFilters,
  type StatusFilter,
} from "@/lib/data/history";
import { useAgentLogs } from "@/lib/data/hooks";
import type { AgentLog } from "@/lib/data/types";
import { inputClassName } from "@/components/vault/amount-input";
import { cn } from "@/lib/utils";
import { HistoryCards, HistoryTable } from "./history-rows";

/** "Hoy" y "7 días" se recalculan cada minuto. */
const NOW_REFRESH_MS = 60_000;

const STATUS_OPTIONS = [
  STATUS_FILTER.all,
  STATUS_FILTER.approved,
  STATUS_FILTER.blocked,
  STATUS_FILTER.error,
] as const satisfies readonly StatusFilter[];

const RANGE_OPTIONS = [DATE_RANGE.today, DATE_RANGE.last7Days, DATE_RANGE.all] as const satisfies readonly DateRange[];

// Historial de la bóveda demo: todos los logs del agente, filtrables (polling de 2 s compartido con el panel).
export function HistoryView() {
  const logs = useAgentLogs();

  if (logs.isPending) return <HistorySkeleton />;

  // Sin datos y sin carga en curso solo queda el error (backend caído o respuesta ilegible).
  if (logs.data === undefined) {
    return (
      <HistoryError
        invalid={isDataSourceError(logs.error) && logs.error.code === DATA_ERROR.invalidResponse}
        retrying={logs.isFetching}
        onRetry={() => void logs.refetch()}
      />
    );
  }

  return <LoadedHistory logs={logs.data} stale={logs.isError} />;
}

// Se monta solo en el cliente, con datos: así la hora actual ("hoy", "7 días") no entra al prerender.
function LoadedHistory({ logs, stale }: { logs: AgentLog[]; stale: boolean }) {
  const now = useNow({ updateInterval: NOW_REFRESH_MS });
  const [filters, setFilters] = useState<HistoryFilters>(DEFAULT_HISTORY_FILTERS);
  const visible = useMemo(() => filterLogs(logs, filters, now), [logs, filters, now]);
  const counts = useMemo(() => countByStatus(logs), [logs]);
  const reset = () => setFilters(DEFAULT_HISTORY_FILTERS);

  return (
    <div className="flex flex-col gap-4">
      {stale ? <ConnectionLost /> : null}
      <FilterBar
        filters={filters}
        counts={counts}
        onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
        onReset={reset}
      />
      <Results logs={visible} total={logs.length} filtered={hasActiveFilters(filters)} onReset={reset} />
    </div>
  );
}

type FilterBarProps = {
  filters: HistoryFilters;
  counts: Record<StatusFilter, number>;
  onChange: (patch: Partial<HistoryFilters>) => void;
  onReset: () => void;
};

function FilterBar({ filters, counts, onChange, onReset }: FilterBarProps) {
  const t = useTranslations("History");
  const searchId = useId();
  const active = hasActiveFilters(filters);

  return (
    <Card className="gap-4 rounded-xl [--card-spacing:--spacing(4)] md:[--card-spacing:--spacing(6)]">
      <div role="search" aria-label={t("filtersLabel")} className="flex flex-col gap-4 px-(--card-spacing)">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={searchId} className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
            {t("searchLabel")}
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id={searchId}
              type="search"
              autoComplete="off"
              spellCheck={false}
              value={filters.query}
              onChange={(event) => onChange({ query: event.target.value })}
              placeholder={t("searchPlaceholder")}
              className={cn(inputClassName, "pl-9 font-mono")}
            />
          </div>
        </div>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-6">
            <Segmented
              label={t("statusLabel")}
              options={STATUS_OPTIONS}
              value={filters.status}
              onSelect={(status) => onChange({ status })}
              renderLabel={(option) => (
                <>
                  {t(`statusFilter.${option}`)}
                  <span className="font-mono text-xs tabular-nums opacity-70">{counts[option]}</span>
                </>
              )}
            />
            <Segmented
              label={t("rangeLabel")}
              options={RANGE_OPTIONS}
              value={filters.range}
              onSelect={(range) => onChange({ range })}
              renderLabel={(option) => t(`range.${option}`)}
            />
          </div>
          {active ? (
            <Button type="button" variant="ghost" size="sm" onClick={onReset} className="self-start lg:self-auto">
              <FilterX aria-hidden="true" />
              {t("clearFilters")}
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

type SegmentedProps<T extends string> = {
  label: string;
  options: readonly T[];
  value: T;
  onSelect: (value: T) => void;
  renderLabel: (value: T) => React.ReactNode;
};

// Grupo de botones de alternancia: un solo valor activo, con aria-pressed.
function Segmented<T extends string>({ label, options, value, onSelect, renderLabel }: SegmentedProps<T>) {
  const labelId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={labelId} className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-wrap gap-1 rounded-lg border border-border bg-input/40 p-1"
      >
        {options.map((option) => {
          const pressed = option === value;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => onSelect(option)}
              className={cn(
                "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                pressed
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {renderLabel(option)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type ResultsProps = { logs: AgentLog[]; total: number; filtered: boolean; onReset: () => void };

function Results({ logs, total, filtered, onReset }: ResultsProps) {
  const t = useTranslations("History");
  const locale = useLocale();

  if (total === 0) return <EmptyHistory />;

  return (
    <div className="flex flex-col gap-3">
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
        {t("results", { shown: logs.length, total })}
      </p>
      {logs.length === 0 && filtered ? (
        <NoMatches onReset={onReset} />
      ) : (
        <>
          <HistoryTable logs={logs} locale={locale} />
          <HistoryCards logs={logs} locale={locale} />
        </>
      )}
    </div>
  );
}

function EmptyHistory() {
  const t = useTranslations("History");
  return (
    <Card className="items-center gap-3 rounded-xl border-dashed px-4 py-12 text-center">
      <ScrollText aria-hidden="true" className="size-6 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">{t("emptyTitle")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{t("emptyDescription")}</p>
      </div>
      <Link
        href="/app/agent"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary-soft transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {t("openConsole")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  );
}

function NoMatches({ onReset }: { onReset: () => void }) {
  const t = useTranslations("History");
  return (
    <Card className="items-center gap-3 rounded-xl border-dashed px-4 py-10 text-center">
      <Search aria-hidden="true" className="size-6 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">{t("noMatchTitle")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">{t("noMatchDescription")}</p>
      </div>
      <Button type="button" variant="outline" onClick={onReset}>
        <FilterX aria-hidden="true" />
        {t("clearFilters")}
      </Button>
    </Card>
  );
}

function ConnectionLost() {
  const t = useTranslations("History");
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-warning">
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      {t("connectionLost")}
    </p>
  );
}

type ErrorProps = { invalid: boolean; retrying: boolean; onRetry: () => void };

function HistoryError({ invalid, retrying, onRetry }: ErrorProps) {
  const t = useTranslations("History");
  return (
    <Card role="alert" className="items-start gap-4 rounded-xl [--card-spacing:--spacing(6)]">
      <div className="flex flex-col gap-4 px-6 sm:flex-row sm:items-start">
        <ServerCrash aria-hidden="true" className="size-6 shrink-0 text-destructive-soft" />
        <div className="flex flex-col gap-2">
          <h2 className="text-lg leading-7 font-semibold">{t("errorTitle")}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {invalid ? t("errorInvalid") : t("errorDescription")}
          </p>
          <div className="pt-2">
            <Button type="button" onClick={onRetry} disabled={retrying}>
              {retrying ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : (
                <RotateCw aria-hidden="true" />
              )}
              {retrying ? t("retrying") : t("retry")}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

function HistorySkeleton() {
  const t = useTranslations("History");
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <Card className="gap-4 rounded-xl px-6" aria-hidden="true">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-full" />
        <div className="flex flex-wrap gap-6">
          <Skeleton className="h-10 w-72 max-w-full" />
          <Skeleton className="h-10 w-56 max-w-full" />
        </div>
      </Card>
      <Card className="gap-4 rounded-xl px-6" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-56 max-w-full" />
            </div>
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </Card>
    </div>
  );
}
