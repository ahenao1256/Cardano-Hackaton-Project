import type { AgentLog } from "./types";

/**
 * Modo en que el backend ejecuta los pagos del agente.
 * - live: transacciones reales en preprod.
 * - simulation: el backend valida las reglas en memoria e inventa el hash.
 * - unknown: todavía no hay forma de saberlo (sin campo del backend y sin pagos con hash).
 */
export const EXECUTION_MODE = {
  live: "live",
  simulation: "simulation",
  unknown: "unknown",
} as const;

export type ExecutionMode = (typeof EXECUTION_MODE)[keyof typeof EXECUTION_MODE];

/** Modo que el backend puede declarar explícitamente (sin "unknown"). */
export type ReportedExecutionMode = Exclude<ExecutionMode, typeof EXECUTION_MODE.unknown>;

// Un hash de transacción de Cardano es blake2b-256: 64 caracteres hex.
const TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;

// En simulación el backend arma el hash con `uuid4().hex + uuid4().hex`: dos UUID v4
// seguidos, cada uno con el nibble de versión "4" en la posición 12 y el de variante
// (8, 9, a o b) en la 16. Un hash real cumple ese patrón por azar con probabilidad
// 1/4096; en ese caso se toma como simulado, que es el error seguro: nunca se enlaza
// un hash inventado a Cardanoscan, como mucho se deja de enlazar uno real.
const UUID4_HEX_PAIR_PATTERN = /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/i;

/** true si el hash no puede existir en la cadena (forma inválida o hash simulado del backend). */
export function isSimulatedTxHash(hash: string): boolean {
  if (!TX_HASH_PATTERN.test(hash)) return true;
  return UUID4_HEX_PAIR_PATTERN.test(hash);
}

type ResolveModeInput = {
  /** Modo declarado por el backend, si lo expone. Manda sobre la inferencia. */
  reported: ReportedExecutionMode | undefined;
  /** Logs del agente, el más reciente primero. */
  logs: readonly AgentLog[] | undefined;
};

/**
 * Decide el modo del backend. Si el backend no lo declara, se infiere del pago más
 * reciente que trae hash: hash real => live; hash simulado => simulation. Sin pagos
 * con hash no hay evidencia y el modo queda "unknown".
 */
export function resolveExecutionMode({ reported, logs }: ResolveModeInput): ExecutionMode {
  if (reported) return reported;
  const latestWithHash = logs?.find((log) => log.txHash !== null);
  if (!latestWithHash) return EXECUTION_MODE.unknown;
  return latestWithHash.simulated ? EXECUTION_MODE.simulation : EXECUTION_MODE.live;
}
