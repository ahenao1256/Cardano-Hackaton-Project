import { queryOptions } from "@tanstack/react-query";
import type { VaultDataSource } from "./source";

/**
 * Polling de 5 s (la SPEC pedía 2 s): en modo on-chain `vault-state` lee Koios y tarda ~2 s,
 * así que sondear cada 2 s encadenaba peticiones. Tras cada tarea del agente las queries se
 * invalidan, así que la consola se actualiza al instante igual.
 */
export const POLL_INTERVAL_MS = 5_000;
/** Un solo reintento: más reintentos solo retrasan el aviso de backend caído. */
const RETRY_COUNT = 1;

export const dataQueryKeys = {
  vault: ["vault"] as const,
  agentLogs: ["agent-logs"] as const,
};

export function vaultQueryOptions(source: VaultDataSource) {
  return queryOptions({
    queryKey: dataQueryKeys.vault,
    queryFn: () => source.getVault(),
    refetchInterval: POLL_INTERVAL_MS,
    retry: RETRY_COUNT,
  });
}

export function agentLogsQueryOptions(source: VaultDataSource) {
  return queryOptions({
    queryKey: dataQueryKeys.agentLogs,
    queryFn: () => source.getLogs(),
    refetchInterval: POLL_INTERVAL_MS,
    retry: RETRY_COUNT,
  });
}
