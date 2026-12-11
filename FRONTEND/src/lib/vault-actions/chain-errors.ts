import { CHAIN_ERROR, ChainError, type ChainErrorCode } from "../chain/types";

/** Código de error de cadena de cualquier excepción; lo que no sea ChainError es `unknown`. */
export function chainErrorCode(error: unknown): ChainErrorCode {
  return error instanceof ChainError ? error.code : CHAIN_ERROR.unknown;
}

/** Hash abreviado para mostrar en toasts y tarjetas. */
export function shortenTokenName(tokenName: string, head = 8, tail = 6): string {
  if (tokenName.length <= head + tail + 1) return tokenName;
  return `${tokenName.slice(0, head)}…${tokenName.slice(-tail)}`;
}
