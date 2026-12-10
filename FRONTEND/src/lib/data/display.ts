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
