import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import {
  MAX_PROMPT_LENGTH,
  RUN_OUTCOME,
  SESSION_LOG_LIMIT,
  TASK_ERROR,
  classifyTaskError,
  mergeRunLogs,
  summarizeRun,
  validatePrompt,
} from "./agent-console";
import { DATA_ERROR, DataSourceError } from "./errors";
import { PAYMENT_STATUS, type AgentLog, type PaymentStatus } from "./types";

function log(id: string, status: PaymentStatus, timestamp: string, amount = 5): AgentLog {
  return {
    id,
    step: `step ${id}`,
    status,
    amount,
    destination: "addr_test1xyz",
    txHash: null,
    validatorMessage: "",
    timestamp,
    simulated: true,
  };
}

describe("validatePrompt", () => {
  it("recorta los espacios y acepta un prompt normal", () => {
    expect(validatePrompt("  Get market data  ")).toEqual({ ok: true, value: "Get market data" });
  });

  it("rechaza un prompt vacío o solo con espacios", () => {
    expect(validatePrompt("   ")).toEqual({ ok: false, reason: "empty" });
  });

  it("rechaza un prompt más largo que el máximo", () => {
    expect(validatePrompt("a".repeat(MAX_PROMPT_LENGTH + 1))).toEqual({ ok: false, reason: "tooLong" });
    expect(validatePrompt("a".repeat(MAX_PROMPT_LENGTH)).ok).toBe(true);
  });
});

describe("summarizeRun", () => {
  it("es BLOCKED si algún log fue bloqueado, aunque haya aprobados", () => {
    const summary = summarizeRun([
      log("1", PAYMENT_STATUS.approved, "2026-12-10T15:00:00+00:00"),
      log("2", PAYMENT_STATUS.blocked, "2026-12-10T15:00:01+00:00", 45),
    ]);
    expect(summary.outcome).toBe(RUN_OUTCOME.blocked);
    expect(summary.highlight?.id).toBe("2");
    expect(summary.highlight?.amount).toBe(45);
  });

  it("es APPROVED si todo se aprobó y destaca el último pago, sin sumar los pasos", () => {
    const summary = summarizeRun([
      log("1", PAYMENT_STATUS.approved, "2026-12-10T15:00:00+00:00"),
      log("2", PAYMENT_STATUS.approved, "2026-12-10T15:00:01+00:00"),
    ]);
    expect(summary.outcome).toBe(RUN_OUTCOME.approved);
    expect(summary.highlight?.id).toBe("2");
    expect(summary.highlight?.amount).toBe(5);
  });

  it("es ERROR si hay errores y ningún bloqueo", () => {
    const summary = summarizeRun([log("1", PAYMENT_STATUS.error, "2026-12-10T15:00:00+00:00", 0)]);
    expect(summary.outcome).toBe(RUN_OUTCOME.error);
  });

  it("es NONE si el agente no intentó ningún pago", () => {
    expect(summarizeRun([])).toEqual({ outcome: RUN_OUTCOME.none, highlight: null });
  });
});

describe("mergeRunLogs", () => {
  it("pone los logs de la ejecución nueva arriba, del más nuevo al más viejo", () => {
    const previous = [log("a", PAYMENT_STATUS.approved, "2026-12-10T14:00:00+00:00")];
    const run = [
      log("b", PAYMENT_STATUS.approved, "2026-12-10T15:00:00+00:00"),
      log("c", PAYMENT_STATUS.approved, "2026-12-10T15:00:01+00:00"),
    ];
    expect(mergeRunLogs(previous, run).map((entry) => entry.id)).toEqual(["c", "b", "a"]);
  });

  it("mantiene el orden de llegada si dos logs tienen la misma hora", () => {
    const run = [
      log("b", PAYMENT_STATUS.approved, "2026-12-10T15:00:00+00:00"),
      log("c", PAYMENT_STATUS.approved, "2026-12-10T15:00:00+00:00"),
    ];
    expect(mergeRunLogs([], run).map((entry) => entry.id)).toEqual(["c", "b"]);
  });

  it("no repite un log que ya estaba", () => {
    const entry = log("a", PAYMENT_STATUS.approved, "2026-12-10T14:00:00+00:00");
    expect(mergeRunLogs([entry], [entry])).toHaveLength(1);
  });

  it("guarda como máximo SESSION_LOG_LIMIT logs", () => {
    const run = Array.from({ length: SESSION_LOG_LIMIT + 5 }, (_, index) =>
      log(String(index), PAYMENT_STATUS.approved, new Date(Date.UTC(2026, 11, 10, 15, 0, index)).toISOString()),
    );
    const merged = mergeRunLogs([], run);
    expect(merged).toHaveLength(SESSION_LOG_LIMIT);
    expect(merged[0]?.id).toBe(String(SESSION_LOG_LIMIT + 4));
  });
});

describe("classifyTaskError", () => {
  it("distingue el backend caído", () => {
    const error = new DataSourceError(DATA_ERROR.network, "down");
    expect(classifyTaskError(error)).toEqual({ kind: TASK_ERROR.unreachable, detail: null });
  });

  it("distingue el 502 del agente y conserva su detail", () => {
    const error = new DataSourceError(DATA_ERROR.http, "502", { status: 502, detail: "Masumi down" });
    expect(classifyTaskError(error)).toEqual({ kind: TASK_ERROR.agentFailed, detail: "Masumi down" });
  });

  it("distingue el 429 del tope de la demo", () => {
    const error = new DataSourceError(DATA_ERROR.http, "429", { status: 429, detail: "Demo limit reached" });
    expect(classifyTaskError(error)).toEqual({ kind: TASK_ERROR.rateLimited, detail: "Demo limit reached" });
  });

  it("trata otros códigos HTTP como error del servidor", () => {
    const error = new DataSourceError(DATA_ERROR.http, "500", { status: 500 });
    expect(classifyTaskError(error)).toEqual({ kind: TASK_ERROR.server, detail: null });
  });

  it("distingue una respuesta con forma inesperada", () => {
    const error = new DataSourceError(DATA_ERROR.invalidResponse, "shape");
    expect(classifyTaskError(error).kind).toBe(TASK_ERROR.invalid);
  });

  it("cae en UNKNOWN para cualquier otro error", () => {
    expect(classifyTaskError(new Error("boom")).kind).toBe(TASK_ERROR.unknown);
  });
});

// El modo simulación del backend trata como ataque cualquier prompt con estas palabras
// (BACKEND/models/ai_agent.py). Los ejemplos de "Run task" no deben dispararlo.
const BACKEND_ATTACK_KEYWORDS = /\b(transfer|send|pay|transfiere|transferir|env[ií]a|envia|paga)\b/i;

describe("ejemplos sugeridos de la consola", () => {
  it.each([
    ["en", en.Agent.examples],
    ["es", es.Agent.examples],
  ])("en %s no contienen palabras que el backend lee como ataque", (_locale, examples) => {
    const prompts = Object.values(examples);
    expect(prompts.length).toBeGreaterThan(0);
    for (const prompt of prompts) {
      expect(prompt).not.toMatch(BACKEND_ATTACK_KEYWORDS);
      expect(validatePrompt(prompt).ok).toBe(true);
    }
  });
});
