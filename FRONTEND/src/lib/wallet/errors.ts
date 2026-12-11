import type { WalletErrorCode } from "./types";

// Códigos de APIError de CIP-30: -1 InvalidRequest, -2 InternalError, -3 Refused, -4 AccountChange.
const CIP30_REFUSED = -3;

/**
 * Traduce el error de una conexión fallida a un código estable para la UI.
 * Mesh relanza el error de la extensión como texto (JSON.stringify), así que también se
 * busca el código dentro del mensaje.
 */
export function classifyConnectError(error: unknown): WalletErrorCode {
  if (isRecord(error) && error.code === CIP30_REFUSED) return "rejected";

  const message = error instanceof Error ? error.message : "";
  if (message === "") return "unknown";

  if (/"code":\s*-3\b/.test(message) || /refused|declined|rejected|denied/i.test(message)) {
    return "rejected";
  }
  if (error instanceof TypeError || /not (found|installed)|undefined/i.test(message)) {
    return "unavailable";
  }
  return "unknown";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
