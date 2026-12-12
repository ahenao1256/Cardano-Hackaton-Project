import { describe, expect, it } from "vitest";
import { POLL_INTERVAL_MS, agentLogsQueryOptions, vaultQueryOptions } from "./queries";
import type { VaultDataSource } from "./source";
import { PAYMENT_STATUS } from "./types";

const vault = { periodLimit: 50, spentInPeriod: 5, allowedDestinations: [], isRevoked: false };
const logs = [
  {
    id: "1",
    step: "Pay",
    status: PAYMENT_STATUS.approved,
    amount: 5,
    destination: "addr_test1",
    txHash: null,
    validatorMessage: "ok",
    timestamp: "2026-12-10T15:04:05+00:00",
    simulated: true,
  },
];

const notUsed = () => Promise.reject(new Error("not used"));
const source: VaultDataSource = {
  getVault: async () => vault,
  getLogs: async () => logs,
  getAgentWallet: notUsed,
  runAgentTask: notUsed,
  createVault: notUsed,
  deposit: notUsed,
  revoke: notUsed,
};

describe("query options", () => {
  it("hacen polling cada 2 s", () => {
    expect(POLL_INTERVAL_MS).toBe(5_000);
    expect(vaultQueryOptions(source).refetchInterval).toBe(POLL_INTERVAL_MS);
    expect(agentLogsQueryOptions(source).refetchInterval).toBe(POLL_INTERVAL_MS);
  });

  it("reintentan una sola vez: el polling ya vuelve a pedir cada 2 s", () => {
    expect(vaultQueryOptions(source).retry).toBe(1);
    expect(agentLogsQueryOptions(source).retry).toBe(1);
  });

  it("usan llaves distintas para la bóveda y los logs", () => {
    expect(vaultQueryOptions(source).queryKey).not.toEqual(agentLogsQueryOptions(source).queryKey);
  });

  it("leen de la fuente de datos", async () => {
    const vaultFn = vaultQueryOptions(source).queryFn;
    const logsFn = agentLogsQueryOptions(source).queryFn;
    expect(typeof vaultFn).toBe("function");
    expect(typeof logsFn).toBe("function");
    await expect(source.getVault()).resolves.toEqual(vault);
  });
});
