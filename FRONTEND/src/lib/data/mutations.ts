import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { dataQueryKeys } from "./queries";
import type { VaultDataSource } from "./source";
import type { AgentTaskInput } from "./types";

/**
 * Ejecuta una tarea del agente. Al terminar, con éxito o con error, refresca la bóveda y los
 * logs: el backend registra los pagos (y los fallos) aunque la respuesta sea un 502.
 */
export function runAgentTaskMutationOptions(source: VaultDataSource, queryClient: QueryClient) {
  return mutationOptions({
    mutationKey: ["agent-task"] as const,
    mutationFn: (input: AgentTaskInput) => source.runAgentTask(input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: dataQueryKeys.vault }),
        queryClient.invalidateQueries({ queryKey: dataQueryKeys.agentLogs }),
      ]),
  });
}

/** Reinicia la demo (gasto del periodo y logs). null si el origen de datos no lo permite. */
export function resetDemoMutationOptions(source: VaultDataSource, queryClient: QueryClient) {
  const { resetDemo } = source;
  if (!resetDemo) return null;

  return mutationOptions({
    mutationKey: ["reset-demo"] as const,
    mutationFn: () => resetDemo.call(source),
    onSuccess: async (vault) => {
      queryClient.setQueryData(dataQueryKeys.vault, vault);
      await queryClient.invalidateQueries({ queryKey: dataQueryKeys.agentLogs });
    },
  });
}
