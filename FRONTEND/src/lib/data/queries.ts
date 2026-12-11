import { queryOptions } from "@tanstack/react-query";
import type { VaultDataSource } from "./source";

/** Polling de la SPEC (§2): 2 s. */
export const POLL_INTERVAL_MS = 2_000;
/** Un solo reintento: con polling de 2 s, más reintentos solo retrasan el aviso de backend caído. */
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
