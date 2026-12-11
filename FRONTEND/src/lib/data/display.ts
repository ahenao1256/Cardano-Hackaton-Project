import { PREPROD_EXPLORER_TX } from "../chain/types";
import { shortenAddress } from "../wallet/format";
import type { AgentLog } from "./types";

const HASH_HEAD = 8;
const HASH_TAIL = 6;
export const LATEST_LOGS_LIMIT = 5;

/** Abrevia las address bech32; cualquier otro destino (p. ej. el del ataque simulado) va tal cual. */
export function displayDestination(destination: string): string {
  return destination.startsWith("addr") ? shortenAddress(destination) : destination;
}

export function shortenHash(hash: string): string {
  if (hash.length <= HASH_HEAD + HASH_TAIL + 1) return hash;
  return `${hash.slice(0, HASH_HEAD)}…${hash.slice(-HASH_TAIL)}`;
}

/** Los pagos más recientes para el panel. El origen ya los entrega del más nuevo al más viejo. */
export function latestLogs(logs: AgentLog[]): AgentLog[] {
  return logs.slice(0, LATEST_LOGS_LIMIT);
}

/**
 * Enlace a Cardanoscan (preprod) del pago, o null si no hay hash o si es simulado:
 * un hash simulado no existe en la cadena y nunca se enlaza.
 */
export function txExplorerUrl(log: Pick<AgentLog, "txHash" | "simulated">): string | null {
  if (log.txHash === null || log.simulated) return null;
  return `${PREPROD_EXPLORER_TX}${encodeURIComponent(log.txHash)}`;
}
