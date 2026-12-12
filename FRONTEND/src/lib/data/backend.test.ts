import { describe, expect, it } from "vitest";
import { createBackendSource } from "./backend";
import { DATA_ERROR, DataSourceError } from "./errors";
import { EXECUTION_MODE } from "./execution-mode";
import { PAYMENT_STATUS } from "./types";

const ADDRESS = "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2ytjqp";

// Hash de un pago real en preprod y uno con la forma de `uuid4().hex + uuid4().hex`.
const REAL_HASH = "9f2c1e7d0a4b3c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5";
const SIMULATED_HASH = "3fa85f6457174562b3fc2c963f66afa6" + "0c1d2e3f4a5b4c6d9e7f8a9b0c1d2e3f";

type Call = { url: string; init: RequestInit | undefined };

// fetch falso que responde con el cuerpo y el código dados y registra cada llamada.
function fakeFetch(body: unknown, status = 200) {
  const calls: Call[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return { fetchImpl, calls };
}

const backendLog = {
  id: "log-1",
  step: "Pay Masumi market data",
  status: "BLOCKED_BY_VALIDATOR",
  amount_ada: 45,
  destination: "external-untrusted-destination",
  tx_hash: null,
  validator_message: "ScriptFailure: Destination not in whitelist",
  timestamp: "2026-12-10T15:04:05+00:00",
};

describe("createBackendSource.getVault", () => {
  it("pide /api/agent/vault-state y mapea a nombres neutrales", async () => {
    const { fetchImpl, calls } = fakeFetch({
      period_limit_ada: 50,
      spent_in_period_ada: 15,
      whitelisted_destinations: [ADDRESS],
      is_revoked: false,
    });
    const source = createBackendSource({ baseUrl: "http://backend.test/", fetchImpl });

    const vault = await source.getVault();

    expect(calls[0]?.url).toBe("http://backend.test/api/agent/vault-state");
    expect(vault).toEqual({
      periodLimit: 50,
      spentInPeriod: 15,
      allowedDestinations: [ADDRESS],
      isRevoked: false,
    });
  });

  it("traduce execution_mode del backend cuando lo expone", async () => {
    const base = {
      period_limit_ada: 50,
      spent_in_period_ada: 0,
      whitelisted_destinations: [ADDRESS],
      is_revoked: false,
    };
    const onchain = createBackendSource({
      baseUrl: "http://backend.test",
      fetchImpl: fakeFetch({ ...base, execution_mode: "onchain" }).fetchImpl,
    });
    const simulation = createBackendSource({
      baseUrl: "http://backend.test",
      fetchImpl: fakeFetch({ ...base, execution_mode: "simulation" }).fetchImpl,
    });

    expect((await onchain.getVault()).executionMode).toBe(EXECUTION_MODE.live);
    expect((await simulation.getVault()).executionMode).toBe(EXECUTION_MODE.simulation);
  });

  it("lanza INVALID_RESPONSE si el backend devuelve una forma inesperada", async () => {
    const { fetchImpl } = fakeFetch({ period_limit_usdm: 20 });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    await expect(source.getVault()).rejects.toMatchObject({ code: DATA_ERROR.invalidResponse });
  });

  it("lanza NETWORK si el backend no responde", async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    const error = await source.getVault().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataSourceError);
    expect(error).toMatchObject({ code: DATA_ERROR.network });
  });

  it("lanza HTTP con el código y el detail del backend", async () => {
    const { fetchImpl } = fakeFetch({ detail: "Gemini API request failed" }, 502);
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    await expect(source.getVault()).rejects.toMatchObject({
      code: DATA_ERROR.http,
      status: 502,
      detail: "Gemini API request failed",
    });
  });

  it("lanza HTTP sin detail cuando el cuerpo no es JSON", async () => {
    const fetchImpl: typeof fetch = async () => new Response("Internal error", { status: 500 });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    await expect(source.getVault()).rejects.toMatchObject({
      code: DATA_ERROR.http,
      status: 500,
      detail: null,
    });
  });
});

describe("createBackendSource.getLogs", () => {
  it("mapea los estados del backend a los del dominio y conserva el orden", async () => {
    const { fetchImpl, calls } = fakeFetch([
      backendLog,
      { ...backendLog, id: "log-0", status: "SUCCESS", amount_ada: 5, tx_hash: "b".repeat(64) },
      { ...backendLog, id: "log-e", status: "ERROR", amount_ada: 0 },
    ]);
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    const logs = await source.getLogs();

    expect(calls[0]?.url).toBe("http://backend.test/api/agent/logs");
    expect(logs.map((l) => l.status)).toEqual([
      PAYMENT_STATUS.blocked,
      PAYMENT_STATUS.approved,
      PAYMENT_STATUS.error,
    ]);
    expect(logs[0]).toEqual({
      id: "log-1",
      step: "Pay Masumi market data",
      status: PAYMENT_STATUS.blocked,
      amount: 45,
      destination: "external-untrusted-destination",
      txHash: null,
      validatorMessage: "ScriptFailure: Destination not in whitelist",
      timestamp: "2026-12-10T15:04:05+00:00",
      simulated: false,
    });
  });

  it("marca como simulado el hash que arma el backend en simulación (dos UUID v4)", async () => {
    const { fetchImpl } = fakeFetch([
      { ...backendLog, status: "SUCCESS", tx_hash: SIMULATED_HASH },
      { ...backendLog, id: "log-r", status: "SUCCESS", tx_hash: REAL_HASH },
    ]);
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    const logs = await source.getLogs();

    expect(logs.map((l) => l.simulated)).toEqual([true, false]);
  });
});

describe("createBackendSource.runAgentTask", () => {
  it("hace POST a /api/agent/execute con el prompt y el ataque simulado", async () => {
    const { fetchImpl, calls } = fakeFetch({ agent_response: "Blocked", logs: [backendLog] });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    const result = await source.runAgentTask({ prompt: "Buy data", simulateAttack: true });

    expect(calls[0]?.url).toBe("http://backend.test/api/agent/execute");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      prompt: "Buy data",
      simulate_attack: true,
      use_real_llm: false,
    });
    expect(result.agentResponse).toBe("Blocked");
    expect(result.logs[0]?.status).toBe(PAYMENT_STATUS.blocked);
  });

  it("en una tarea normal deja que el backend use su LLM por defecto", async () => {
    const { fetchImpl, calls } = fakeFetch({ agent_response: "Done", logs: [] });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    await source.runAgentTask({ prompt: "Buy data", simulateAttack: false });

    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      prompt: "Buy data",
      simulate_attack: false,
    });
  });
});

describe("createBackendSource.resetDemo", () => {
  it("hace POST a /api/agent/reset-demo y devuelve la bóveda reiniciada", async () => {
    const { fetchImpl, calls } = fakeFetch({
      period_limit_ada: 50,
      spent_in_period_ada: 0,
      whitelisted_destinations: [ADDRESS],
      is_revoked: false,
    });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    const vault = await source.resetDemo?.();

    expect(calls[0]?.url).toBe("http://backend.test/api/agent/reset-demo");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(vault).toEqual({
      periodLimit: 50,
      spentInPeriod: 0,
      allowedDestinations: [ADDRESS],
      isRevoked: false,
    });
  });
});

describe("createBackendSource.getAgentWallet", () => {
  it("mapea la billetera del agente", async () => {
    const { fetchImpl, calls } = fakeFetch({ address: ADDRESS, pub_key_hash: "ab", network: "preprod" });
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    expect(await source.getAgentWallet()).toEqual({ address: ADDRESS, pubKeyHash: "ab", network: "preprod" });
    expect(calls[0]?.url).toBe("http://backend.test/api/wallet/agent-info");
  });
});

describe("createBackendSource sin endpoints", () => {
  it("createVault, deposit y revoke lanzan NOT_IMPLEMENTED", async () => {
    const { fetchImpl, calls } = fakeFetch({});
    const source = createBackendSource({ baseUrl: "http://backend.test", fetchImpl });

    await expect(
      source.createVault({ periodLimit: 20, allowedDestinations: [ADDRESS], initialDeposit: 50 }),
    ).rejects.toMatchObject({ code: DATA_ERROR.notImplemented });
    await expect(source.deposit({ amount: 10 })).rejects.toMatchObject({ code: DATA_ERROR.notImplemented });
    await expect(source.revoke()).rejects.toMatchObject({ code: DATA_ERROR.notImplemented });
    expect(calls).toHaveLength(0);
  });
});
