import { describe, expect, it } from "vitest";
import {
  countByStatus,
  DATE_RANGE,
  DEFAULT_HISTORY_FILTERS,
  filterLogs,
  hasActiveFilters,
  rangeStart,
  STATUS_FILTER,
  type HistoryFilters,
} from "./history";
import { PAYMENT_STATUS, type AgentLog } from "./types";

// Fechas locales: el filtro "hoy" usa el día calendario del usuario.
const NOW = new Date(2026, 11, 11, 15, 30);

function log(overrides: Partial<AgentLog> & Pick<AgentLog, "id">): AgentLog {
  return {
    step: "pay",
    status: PAYMENT_STATUS.approved,
    amount: 2,
    destination: "addr_test1qpexampledestination",
    txHash: null,
    validatorMessage: "",
    timestamp: NOW.toISOString(),
    simulated: false,
    ...overrides,
  };
}

const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month, day, hour).toISOString();

const LOGS: AgentLog[] = [
  log({ id: "today-ok", timestamp: at(2026, 11, 11, 9), txHash: "AbCdEf0123456789" }),
  log({
    id: "today-blocked",
    status: PAYMENT_STATUS.blocked,
    destination: "external-untrusted-destination",
    timestamp: at(2026, 11, 11, 0),
  }),
  log({ id: "yesterday-error", status: PAYMENT_STATUS.error, timestamp: at(2026, 11, 10, 23) }),
  log({ id: "six-days-ago", timestamp: at(2026, 11, 5, 0) }),
  log({ id: "seven-days-ago", timestamp: at(2026, 11, 4, 23) }),
  log({ id: "bad-date", timestamp: "not-a-date" }),
];

const ids = (logs: AgentLog[]) => logs.map((entry) => entry.id);
const filters = (overrides: Partial<HistoryFilters>): HistoryFilters => ({ ...DEFAULT_HISTORY_FILTERS, ...overrides });

describe("rangeStart", () => {
  it("no limita con el rango 'todo'", () => {
    expect(rangeStart(DATE_RANGE.all, NOW)).toBeNull();
  });

  it("'hoy' empieza a la medianoche local", () => {
    expect(rangeStart(DATE_RANGE.today, NOW)).toBe(new Date(2026, 11, 11).getTime());
  });

  it("'7 días' incluye hoy y los 6 días anteriores", () => {
    expect(rangeStart(DATE_RANGE.last7Days, NOW)).toBe(new Date(2026, 11, 5).getTime());
  });
});

describe("filterLogs", () => {
  it("sin filtros devuelve todo en el mismo orden", () => {
    expect(ids(filterLogs(LOGS, DEFAULT_HISTORY_FILTERS, NOW))).toEqual(ids(LOGS));
  });

  it("filtra por estado", () => {
    expect(ids(filterLogs(LOGS, filters({ status: STATUS_FILTER.blocked }), NOW))).toEqual(["today-blocked"]);
    expect(ids(filterLogs(LOGS, filters({ status: STATUS_FILTER.error }), NOW))).toEqual(["yesterday-error"]);
  });

  it("'hoy' deja solo los logs desde la medianoche y descarta fechas inválidas", () => {
    expect(ids(filterLogs(LOGS, filters({ range: DATE_RANGE.today }), NOW))).toEqual(["today-ok", "today-blocked"]);
  });

  it("'7 días' corta en el borde del séptimo día", () => {
    expect(ids(filterLogs(LOGS, filters({ range: DATE_RANGE.last7Days }), NOW))).toEqual([
      "today-ok",
      "today-blocked",
      "yesterday-error",
      "six-days-ago",
    ]);
  });

  it("busca por destino sin distinguir mayúsculas e ignorando espacios", () => {
    expect(ids(filterLogs(LOGS, filters({ query: "  EXTERNAL " }), NOW))).toEqual(["today-blocked"]);
  });

  it("busca por hash de transacción", () => {
    expect(ids(filterLogs(LOGS, filters({ query: "abcdef01" }), NOW))).toEqual(["today-ok"]);
  });

  it("combina los tres filtros", () => {
    const result = filterLogs(
      LOGS,
      filters({ status: STATUS_FILTER.approved, range: DATE_RANGE.last7Days, query: "addr_test1" }),
      NOW,
    );
    expect(ids(result)).toEqual(["today-ok", "six-days-ago"]);
  });

  it("devuelve vacío si nada coincide", () => {
    expect(filterLogs(LOGS, filters({ query: "no-existe" }), NOW)).toEqual([]);
  });
});

describe("countByStatus", () => {
  it("cuenta el total y cada estado", () => {
    expect(countByStatus(LOGS)).toEqual({ all: 6, approved: 4, blocked: 1, error: 1 });
  });
});

describe("hasActiveFilters", () => {
  it("es false con los filtros por defecto o con búsqueda en blanco", () => {
    expect(hasActiveFilters(DEFAULT_HISTORY_FILTERS)).toBe(false);
    expect(hasActiveFilters(filters({ query: "   " }))).toBe(false);
  });

  it("es true si cualquier filtro cambia", () => {
    expect(hasActiveFilters(filters({ status: STATUS_FILTER.approved }))).toBe(true);
    expect(hasActiveFilters(filters({ range: DATE_RANGE.today }))).toBe(true);
    expect(hasActiveFilters(filters({ query: "addr" }))).toBe(true);
  });
});
