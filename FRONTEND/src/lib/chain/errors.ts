// Traduce lo que lanzan la wallet, tx3-sdk, el proxy TRP y Koios a `ChainError` con un
// código de CHAIN_ERROR, para que la UI muestre un mensaje claro sin conocer las librerías.

import { trp, FinalizedFailedError, FinalizedTimeoutError } from "tx3-sdk";
import { CHAIN_ERROR, ChainError, type ChainErrorCode } from "./types";
import { KoiosError } from "./koios";

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null) {
    const info = Reflect.get(error, "info");
    const message = Reflect.get(error, "message");
    if (typeof info === "string") return info;
    if (typeof message === "string") return message;
  }
  return String(error);
}

/** Código numérico de un error CIP-30 (APIError, TxSignError), si lo trae. */
function cip30Code(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const code = Reflect.get(error, "code");
  return typeof code === "number" ? code : null;
}

/** Recorre la cadena de `cause` (la wallet envuelve el error original). */
function* causes(error: unknown): Generator<unknown> {
  let current: unknown = error;
  for (let depth = 0; current !== undefined && current !== null && depth < 5; depth++) {
    yield current;
    current = typeof current === "object" ? Reflect.get(current, "cause") : undefined;
  }
}

const REJECTED = /declin|reject|refus|cancel|denied/i;
const COLLATERAL = /collateral/i;
const FUNDS = /insufficient|not enough|balance|utxo.*(not|no) (found|resolved)|ValueNotConserved|min(imum)? ?(ada|utxo)/i;
const SCRIPT = /script|validator|redeemer|phase.?2|eval/i;
const NETWORK = /fetch|network|timeout|timed out|ECONN|502|503|504/i;

/** Clasifica cualquier error de una acción on-chain. */
export function classifyChainError(error: unknown): ChainErrorCode {
  if (error instanceof ChainError) return error.code;

  for (const e of causes(error)) {
    // CIP-30: APIError Refused = -3, TxSignError UserDeclined = 2.
    const code = cip30Code(e);
    if (code === -3 || code === 2) return CHAIN_ERROR.rejected;
  }

  if (error instanceof trp.InputNotResolvedError) {
    return error.diagnostic.query.collateral ? CHAIN_ERROR.noCollateral : CHAIN_ERROR.insufficientFunds;
  }
  if (error instanceof trp.TxScriptFailureError) return CHAIN_ERROR.scriptFailure;
  if (
    error instanceof trp.NetworkError ||
    error instanceof trp.HttpError ||
    error instanceof FinalizedTimeoutError ||
    error instanceof FinalizedFailedError ||
    error instanceof KoiosError
  ) {
    return CHAIN_ERROR.network;
  }

  const text = [...causes(error)].map(messageOf).join(" | ");
  // El orden importa: un fallo de script puede decir "rejected", así que el rechazo
  // genérico va al final y solo el mensaje del firmador CIP-30 gana de entrada.
  if (/CIP-30: the wallet did not sign/.test(text)) return CHAIN_ERROR.rejected;
  if (COLLATERAL.test(text)) return CHAIN_ERROR.noCollateral;
  if (SCRIPT.test(text)) return CHAIN_ERROR.scriptFailure;
  if (FUNDS.test(text)) return CHAIN_ERROR.insufficientFunds;
  if (NETWORK.test(text)) return CHAIN_ERROR.network;
  if (REJECTED.test(text)) return CHAIN_ERROR.rejected;
  return CHAIN_ERROR.unknown;
}

/** Envuelve cualquier error en `ChainError` (los que ya lo son pasan tal cual). */
export function toChainError(error: unknown): ChainError {
  if (error instanceof ChainError) return error;
  const chainError = new ChainError(classifyChainError(error), messageOf(error));
  Object.defineProperty(chainError, "cause", { value: error, enumerable: false });
  return chainError;
}
