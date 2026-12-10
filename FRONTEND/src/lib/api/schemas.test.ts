import { describe, expect, it } from "vitest";
import {
  agentExecutionLogSchema,
  agentLogsSchema,
  agentTaskResponseSchema,
  agentWalletInfoSchema,
  vaultRulesStateSchema,
} from "./schemas";

// Respuestas tal como las devuelve hoy el backend (BACKEND/schemas/vault_schemas.py).
const vaultState = {
  period_limit_ada: 50,
  spent_in_period_ada: 15,
  whitelisted_destinations: ["addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp"],
  is_revoked: false,
};

const log = {
  id: "3f2c1a8e-1b2c-4d5e-8f90-123456789abc",
  step: "Pay Masumi market data",
  status: "SUCCESS",
  amount_ada: 5,
  destination: "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp",
  tx_hash: "a".repeat(64),
  validator_message: "Payment approved",
  timestamp: "2026-12-10T15:04:05.123456+00:00",
};

describe("vaultRulesStateSchema", () => {
  it("acepta el estado de la bóveda del backend", () => {
    expect(vaultRulesStateSchema.parse(vaultState)).toEqual(vaultState);
  });

  it("rechaza un estado sin el tope del periodo", () => {
    const withoutLimit: Partial<typeof vaultState> = { ...vaultState };
    delete withoutLimit.period_limit_ada;
    expect(vaultRulesStateSchema.safeParse(withoutLimit).success).toBe(false);
  });

  it("rechaza montos negativos", () => {
    const result = vaultRulesStateSchema.safeParse({ ...vaultState, spent_in_period_ada: -1 });
    expect(result.success).toBe(false);
  });
});

describe("agentExecutionLogSchema", () => {
  it("acepta un log con tx_hash nulo", () => {
    expect(agentExecutionLogSchema.parse({ ...log, tx_hash: null }).tx_hash).toBeNull();
  });

  it("rechaza un estado desconocido", () => {
    expect(agentExecutionLogSchema.safeParse({ ...log, status: "PENDING" }).success).toBe(false);
  });

  it("acepta los tres estados del backend", () => {
    for (const status of ["SUCCESS", "BLOCKED_BY_VALIDATOR", "ERROR"]) {
      expect(agentExecutionLogSchema.safeParse({ ...log, status }).success).toBe(true);
    }
  });
});

describe("agentLogsSchema", () => {
  it("acepta una lista vacía", () => {
    expect(agentLogsSchema.parse([])).toEqual([]);
  });

  it("rechaza un objeto en lugar de una lista", () => {
    expect(agentLogsSchema.safeParse(log).success).toBe(false);
  });
});

describe("agentTaskResponseSchema", () => {
  it("acepta la respuesta de /execute con sus logs", () => {
    const parsed = agentTaskResponseSchema.parse({ agent_response: "Done", logs: [log] });
    expect(parsed.logs).toHaveLength(1);
  });
});

describe("agentWalletInfoSchema", () => {
  it("acepta la información de la billetera del agente", () => {
    const info = { address: "addr_test1abc", pub_key_hash: "ab".repeat(28), network: "preprod" };
    expect(agentWalletInfoSchema.parse(info)).toEqual(info);
  });
});
