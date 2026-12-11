import { describe, expect, it } from "vitest";
import { EXECUTION_MODE, isSimulatedTxHash, resolveExecutionMode } from "./execution-mode";
import { PAYMENT_STATUS, type AgentLog } from "./types";

// Hash con la forma de `uuid4().hex + uuid4().hex` (lo que devuelve el backend en simulación).
const SIMULATED_HASH = "3fa85f6457174562b3fc2c963f66afa6" + "0c1d2e3f4a5b4c6d9e7f8a9b0c1d2e3f";
const REAL_HASH = "9f2c1e7d0a4b3c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5";

const log = (id: string, txHash: string | null): AgentLog => ({
  id,
  step: "Pay",
  status: PAYMENT_STATUS.approved,
  amount: 5,
  destination: "addr_test1",
  txHash,
  validatorMessage: "",
  timestamp: "2026-12-10T15:04:05+00:00",
  simulated: txHash !== null && isSimulatedTxHash(txHash),
});

describe("isSimulatedTxHash", () => {
  it("reconoce el hash simulado del backend (dos UUID v4)", () => {
    expect(SIMULATED_HASH).toHaveLength(64);
    expect(isSimulatedTxHash(SIMULATED_HASH)).toBe(true);
    expect(isSimulatedTxHash(SIMULATED_HASH.toUpperCase())).toBe(true);
  });

  it("acepta un hash real de 64 hex", () => {
    expect(REAL_HASH).toHaveLength(64);
    expect(isSimulatedTxHash(REAL_HASH)).toBe(false);
  });

  it("trata como simulado lo que no tiene forma de hash de Cardano", () => {
    expect(isSimulatedTxHash("abc")).toBe(true);
    expect(isSimulatedTxHash("z".repeat(64))).toBe(true);
    expect(isSimulatedTxHash(`${REAL_HASH}00`)).toBe(true);
  });
});

describe("resolveExecutionMode", () => {
  it("usa el modo que declara el backend aunque los logs digan otra cosa", () => {
    expect(resolveExecutionMode({ reported: EXECUTION_MODE.simulation, logs: [log("a", REAL_HASH)] })).toBe(
      EXECUTION_MODE.simulation,
    );
    expect(resolveExecutionMode({ reported: EXECUTION_MODE.live, logs: [] })).toBe(EXECUTION_MODE.live);
  });

  it("infiere live del pago más reciente con hash real", () => {
    const logs = [log("blocked", null), log("real", REAL_HASH), log("old", SIMULATED_HASH)];
    expect(resolveExecutionMode({ reported: undefined, logs })).toBe(EXECUTION_MODE.live);
  });

  it("infiere simulation del pago más reciente con hash simulado", () => {
    const logs = [log("sim", SIMULATED_HASH), log("old", REAL_HASH)];
    expect(resolveExecutionMode({ reported: undefined, logs })).toBe(EXECUTION_MODE.simulation);
  });

  it("queda unknown sin logs o sin pagos con hash", () => {
    expect(resolveExecutionMode({ reported: undefined, logs: undefined })).toBe(EXECUTION_MODE.unknown);
    expect(resolveExecutionMode({ reported: undefined, logs: [log("blocked", null)] })).toBe(
      EXECUTION_MODE.unknown,
    );
  });
});
