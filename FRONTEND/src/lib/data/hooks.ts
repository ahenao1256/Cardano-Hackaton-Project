"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DATA_ERROR, DataSourceError } from "./errors";
import { EXECUTION_MODE, resolveExecutionMode, type ExecutionMode } from "./execution-mode";
import { getDataSource } from "./index";
import { resetDemoMutationOptions, runAgentTaskMutationOptions } from "./mutations";
import { agentLogsQueryOptions, vaultQueryOptions } from "./queries";

/** Estado de la bóveda, con polling de 2 s. */
export function useVault() {
  return useQuery(vaultQueryOptions(getDataSource()));
}

/** Logs del agente (el más reciente primero), con polling de 2 s. */
export function useAgentLogs() {
  return useQuery(agentLogsQueryOptions(getDataSource()));
}

/**
 * Modo del backend (pagos reales en preprod o simulados). Comparte caché con
 * useVault y useAgentLogs, así que no agrega peticiones.
 */
export function useExecutionMode(): ExecutionMode {
  const vault = useVault();
  const logs = useAgentLogs();
  return resolveExecutionMode({ reported: vault.data?.executionMode, logs: logs.data });
}

/** Ejecuta una tarea del agente; al terminar refresca la bóveda y los logs. */
export function useRunAgentTask() {
  const queryClient = useQueryClient();
  return useMutation(runAgentTaskMutationOptions(getDataSource(), queryClient));
}

const resetUnavailable = () =>
  Promise.reject(new DataSourceError(DATA_ERROR.notImplemented, "resetDemo is not available"));

/**
 * Reinicia la demo. `available` es false si el origen de datos no lo permite o si el
 * backend paga de verdad en preprod: ahí el gasto vive en la cadena y el backend
 * responde 403 a `reset-demo`.
 */
export function useResetDemo() {
  const queryClient = useQueryClient();
  const mode = useExecutionMode();
  const options = resetDemoMutationOptions(getDataSource(), queryClient);
  const mutation = useMutation(options ?? { mutationKey: ["reset-demo"], mutationFn: resetUnavailable });
  return { available: options !== null && mode !== EXECUTION_MODE.live, ...mutation };
}
