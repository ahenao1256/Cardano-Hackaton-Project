// Obtiene el API CIP-30 completo (`window.cardano[id].enable()`) de la wallet que ya conectó
// el motor de src/lib/wallet. Si el sitio ya está autorizado, la extensión no vuelve a pedir
// permiso.

import { CHAIN_ERROR, ChainError } from "./types";
import type { Cip30Api } from "./wallet-signer";

function isCip30Api(value: unknown): value is Cip30Api {
  if (typeof value !== "object" || value === null) return false;
  return ["getChangeAddress", "getNetworkId", "signTx"].every(
    (method) => typeof Reflect.get(value, method) === "function",
  );
}

export async function enableWallet(walletId: string): Promise<Cip30Api> {
  if (typeof window === "undefined") throw new ChainError(CHAIN_ERROR.noWallet, "no browser");
  const cardano: unknown = Reflect.get(window, "cardano");
  const entry: unknown = typeof cardano === "object" && cardano !== null ? Reflect.get(cardano, walletId) : null;
  const enable: unknown = typeof entry === "object" && entry !== null ? Reflect.get(entry, "enable") : null;
  if (typeof enable !== "function") {
    throw new ChainError(CHAIN_ERROR.noWallet, `wallet "${walletId}" is not installed`);
  }
  let api: unknown;
  try {
    api = await enable.call(entry);
  } catch (cause) {
    throw new ChainError(CHAIN_ERROR.rejected, `the wallet refused to connect: ${String(cause)}`);
  }
  if (!isCip30Api(api)) throw new ChainError(CHAIN_ERROR.noWallet, "the wallet does not expose the CIP-30 API");
  return api;
}
