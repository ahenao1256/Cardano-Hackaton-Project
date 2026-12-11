import { DATA_ERROR, isDataSourceError } from "./errors";
import { PAYMENT_STATUS, type AgentLog } from "./types";

/** Largo máximo de la tarea que se le manda al agente. */
export const MAX_PROMPT_LENGTH = 500;
/** Logs que la consola conserva en pantalla durante la sesión. */
export const SESSION_LOG_LIMIT = 20;

export type PromptValidation =
  | { ok: true; value: string }
  | { ok: false; reason: "empty" | "tooLong" };

export function validatePrompt(prompt: string): PromptValidation {
  const value = prompt.trim();
  if (value === "") return { ok: false, reason: "empty" };
  if (value.length > MAX_PROMPT_LENGTH) return { ok: false, reason: "tooLong" };
  return { ok: true, value };
}

export const RUN_OUTCOME = {
  approved: "approved",
  blocked: "blocked",
  error: "error",
  /** El agente respondió sin intentar ningún pago. */
  none: "none",
} as const;

export type RunOutcome = (typeof RUN_OUTCOME)[keyof typeof RUN_OUTCOME];

export type RunSummary = {
  outcome: RunOutcome;
  /**
   * El log que explica el resultado: el último bloqueado, el último error o el último aprobado.
   * Su monto es el que se muestra: no se suman los logs, porque el backend registra un mismo
   * pago en dos pasos (la solicitud x402 y la entrega del dato) y la suma duplicaría el gasto.
   */
  highlight: AgentLog | null;
};

function lastWithStatus(logs: AgentLog[], status: AgentLog["status"]): AgentLog | null {
  for (let index = logs.length - 1; index >= 0; index -= 1) {
    const entry = logs[index];
    if (entry?.status === status) return entry;
  }
  return null;
}

/**
 * Resume una ejecución del agente. Un bloqueo manda sobre todo lo demás: es el momento que
 * la consola tiene que hacer evidente.
 */
export function summarizeRun(logs: AgentLog[]): RunSummary {
  const blocked = lastWithStatus(logs, PAYMENT_STATUS.blocked);
  const failed = lastWithStatus(logs, PAYMENT_STATUS.error);
  const approved = lastWithStatus(logs, PAYMENT_STATUS.approved);

  const outcome = blocked
    ? RUN_OUTCOME.blocked
    : failed
      ? RUN_OUTCOME.error
      : approved
        ? RUN_OUTCOME.approved
        : RUN_OUTCOME.none;

  return { outcome, highlight: blocked ?? failed ?? approved };
}

function timeOf(entry: AgentLog): number {
  const time = Date.parse(entry.timestamp);
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Suma los logs de una ejecución (en orden cronológico, como los devuelve el backend) a los
 * que ya están en pantalla: lo más nuevo arriba, sin repetidos y con un tope.
 */
export function mergeRunLogs(previous: AgentLog[], run: AgentLog[]): AgentLog[] {
  const known = new Set(previous.map((entry) => entry.id));
  const fresh = run
    .filter((entry) => !known.has(entry.id))
    .map((entry, index) => ({ entry, index }))
    // Del más nuevo al más viejo; con la misma hora gana el que llegó después.
    .sort((a, b) => timeOf(b.entry) - timeOf(a.entry) || b.index - a.index)
    .map(({ entry }) => entry);

  return [...fresh, ...previous].slice(0, SESSION_LOG_LIMIT);
}

export const TASK_ERROR = {
  /** El backend no responde. */
  unreachable: "unreachable",
  /** 502: falló el agente o el servicio que intentó pagar. */
  agentFailed: "agentFailed",
  /** 429: el backend alcanzó el tope de tareas por hora de la demo. */
  rateLimited: "rateLimited",
  /** Otro código HTTP de error. */
  server: "server",
  /** Respondió con una forma que el frontend no entiende. */
  invalid: "invalid",
  unknown: "unknown",
} as const;

export type TaskErrorKind = (typeof TASK_ERROR)[keyof typeof TASK_ERROR];

const BAD_GATEWAY = 502;
const TOO_MANY_REQUESTS = 429;

export function classifyTaskError(error: unknown): { kind: TaskErrorKind; detail: string | null } {
  if (!isDataSourceError(error)) return { kind: TASK_ERROR.unknown, detail: null };

  switch (error.code) {
    case DATA_ERROR.network:
      return { kind: TASK_ERROR.unreachable, detail: null };
    case DATA_ERROR.invalidResponse:
      return { kind: TASK_ERROR.invalid, detail: null };
    case DATA_ERROR.http:
      if (error.status === BAD_GATEWAY) return { kind: TASK_ERROR.agentFailed, detail: error.detail };
      if (error.status === TOO_MANY_REQUESTS) return { kind: TASK_ERROR.rateLimited, detail: error.detail };
      return { kind: TASK_ERROR.server, detail: null };
    default:
      return { kind: TASK_ERROR.unknown, detail: null };
  }
}
