import { PAYMENT_STATUS, type AgentLog, type PaymentStatus } from "./types";

// Filtros del historial: estado, rango de fecha y búsqueda por destino o hash.
// Es lógica pura (sin React) para poder probarla con vitest.

export const STATUS_FILTER = {
  all: "all",
  ...PAYMENT_STATUS,
} as const;

export type StatusFilter = (typeof STATUS_FILTER)[keyof typeof STATUS_FILTER];

export const DATE_RANGE = {
  today: "today",
  last7Days: "last7Days",
  all: "all",
} as const;

export type DateRange = (typeof DATE_RANGE)[keyof typeof DATE_RANGE];

export type HistoryFilters = {
  status: StatusFilter;
  range: DateRange;
  query: string;
};

export const DEFAULT_HISTORY_FILTERS: HistoryFilters = {
  status: STATUS_FILTER.all,
  range: DATE_RANGE.all,
  query: "",
};

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS = 7;

/** Inicio del rango en milisegundos, o null si el rango no limita (todo). */
export function rangeStart(range: DateRange, now: Date): number | null {
  if (range === DATE_RANGE.all) return null;
  // "Hoy" es el día calendario local del usuario, desde la medianoche.
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === DATE_RANGE.today) return midnight;
  // "7 días" = hoy y los 6 días anteriores completos.
  return midnight - (RANGE_DAYS - 1) * DAY_MS;
}

function matchesQuery(log: AgentLog, needle: string): boolean {
  if (needle === "") return true;
  const destination = log.destination.toLowerCase();
  const hash = log.txHash?.toLowerCase() ?? "";
  return destination.includes(needle) || hash.includes(needle);
}

/**
 * Aplica los filtros sin cambiar el orden de origen (el más reciente primero).
 * Con un rango de fecha activo, un log con fecha inválida queda fuera: no se puede ubicar.
 */
export function filterLogs(logs: readonly AgentLog[], filters: HistoryFilters, now: Date): AgentLog[] {
  const start = rangeStart(filters.range, now);
  const needle = filters.query.trim().toLowerCase();

  return logs.filter((log) => {
    if (filters.status !== STATUS_FILTER.all && log.status !== filters.status) return false;
    if (start !== null) {
      const time = new Date(log.timestamp).getTime();
      if (Number.isNaN(time) || time < start) return false;
    }
    return matchesQuery(log, needle);
  });
}

/** Cuántos logs hay de cada estado (para los contadores de los filtros). */
export function countByStatus(logs: readonly AgentLog[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    [STATUS_FILTER.all]: logs.length,
    [STATUS_FILTER.approved]: 0,
    [STATUS_FILTER.blocked]: 0,
    [STATUS_FILTER.error]: 0,
  };
  for (const log of logs) counts[log.status satisfies PaymentStatus] += 1;
  return counts;
}

export function hasActiveFilters(filters: HistoryFilters): boolean {
  return (
    filters.status !== DEFAULT_HISTORY_FILTERS.status ||
    filters.range !== DEFAULT_HISTORY_FILTERS.range ||
    filters.query.trim() !== ""
  );
}
