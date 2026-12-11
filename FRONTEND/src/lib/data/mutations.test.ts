import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { resetDemoMutationOptions, runAgentTaskMutationOptions } from "./mutations";
import { dataQueryKeys } from "./queries";
import type { VaultDataSource } from "./source";
import type { AgentTaskResult, Vault } from "./types";

const vault: Vault = { periodLimit: 50, spentInPeriod: 0, allowedDestinations: [], isRevoked: false };
const result: AgentTaskResult = { agentResponse: "done", logs: [] };
const notUsed = () => Promise.reject(new Error("not used"));

function makeSource(overrides: Partial<VaultDataSource> = {}): VaultDataSource {
  return {
    getVault: notUsed,
    getLogs: notUsed,
    getAgentWallet: notUsed,
    runAgentTask: notUsed,
    createVault: notUsed,
    deposit: notUsed,
    revoke: notUsed,
    ...overrides,
  };
}

function invalidatedKeys(queryClient: QueryClient) {
  const spy = vi.spyOn(queryClient, "invalidateQueries");
  return () => spy.mock.calls.map(([filters]) => filters?.queryKey);
}

describe("runAgentTaskMutationOptions", () => {
  it("manda la tarea a la fuente de datos", async () => {
    const runAgentTask = vi.fn(async () => result);
    const options = runAgentTaskMutationOptions(makeSource({ runAgentTask }), new QueryClient());

    await expect(options.mutationFn?.({ prompt: "hi", simulateAttack: true }, undefined as never)).resolves.toBe(
      result,
    );
    expect(runAgentTask).toHaveBeenCalledWith({ prompt: "hi", simulateAttack: true });
  });

  it("al terminar invalida la bóveda y los logs", async () => {
    const queryClient = new QueryClient();
    const keys = invalidatedKeys(queryClient);
    const options = runAgentTaskMutationOptions(makeSource(), queryClient);

    await options.onSettled?.(result, null, { prompt: "hi", simulateAttack: false }, undefined, undefined as never);

    expect(keys()).toEqual(expect.arrayContaining([dataQueryKeys.vault, dataQueryKeys.agentLogs]));
  });

  it("también invalida si la tarea falló: el backend pudo registrar un log de error", async () => {
    const queryClient = new QueryClient();
    const keys = invalidatedKeys(queryClient);
    const options = runAgentTaskMutationOptions(makeSource(), queryClient);

    await options.onSettled?.(undefined, new Error("502"), { prompt: "hi", simulateAttack: false }, undefined, undefined as never);

    expect(keys()).toEqual(expect.arrayContaining([dataQueryKeys.vault, dataQueryKeys.agentLogs]));
  });
});

describe("resetDemoMutationOptions", () => {
  it("no existe si la fuente no sabe reiniciar la demo", () => {
    expect(resetDemoMutationOptions(makeSource(), new QueryClient())).toBeNull();
  });

  it("reinicia, guarda la bóveda nueva en caché e invalida los logs", async () => {
    const queryClient = new QueryClient();
    const keys = invalidatedKeys(queryClient);
    const resetDemo = vi.fn(async () => vault);
    const options = resetDemoMutationOptions(makeSource({ resetDemo }), queryClient);

    const fresh = await options?.mutationFn?.(undefined, undefined as never);
    await options?.onSuccess?.(vault, undefined, undefined, undefined as never);

    expect(fresh).toBe(vault);
    expect(queryClient.getQueryData(dataQueryKeys.vault)).toEqual(vault);
    expect(keys()).toEqual(expect.arrayContaining([dataQueryKeys.agentLogs]));
  });
});
