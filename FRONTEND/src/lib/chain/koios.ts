// Lecturas de cadena con Koios (preprod, API pública sin llave). Se usa para listar las bóvedas
// del dueño, elegir la UTxO semilla al crear y confirmar que una tx ya entró en un bloque.
// Koios no manda Access-Control-Allow-Origin a otros orígenes, así que el navegador pasa por
// el rewrite `/api/koios/*` de next.config.ts (destino: KOIOS_URL o preprod.koios.rest).

import type { OnChainVault } from "./types";
import { decodeVaultDatum } from "./datum";

/** Ruta del rewrite de Next hacia Koios (mismo origen). */
export const KOIOS_PROXY_PATH = "/api/koios";
const LOVELACE_PER_ADA = 1_000_000;

/** Forma mínima de una UTxO de `POST /address_utxos` con `_extended: true`. */
export interface KoiosUtxo {
  tx_hash: string;
  tx_index: number;
  value: string;
  inline_datum?: { bytes?: string | null } | null;
  asset_list?: Array<{ policy_id: string; asset_name: string | null; quantity: string }> | null;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

async function postJson(path: string, body: unknown, fetchImpl: FetchLike): Promise<unknown> {
  const response = await fetchImpl(`${KOIOS_PROXY_PATH}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new KoiosError(`Koios ${path} answered ${response.status}`);
  return response.json();
}

export class KoiosError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KoiosError";
  }
}

function isKoiosUtxo(value: unknown): value is KoiosUtxo {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.tx_hash === "string" && typeof v.tx_index === "number" && typeof v.value === "string";
}

/** UTxO sin gastar de una dirección (con datums y activos). */
export async function fetchAddressUtxos(address: string, fetchImpl: FetchLike = fetch): Promise<KoiosUtxo[]> {
  const data = await postJson("/address_utxos", { _addresses: [address], _extended: true }, fetchImpl);
  if (!Array.isArray(data)) throw new KoiosError("Koios address_utxos did not return a list");
  return data.filter(isKoiosUtxo);
}

export const lovelaceOf = (utxo: KoiosUtxo): number => Number(utxo.value);

/** true si la UTxO solo trae ADA (sin tokens nativos). */
export const isPureAda = (utxo: KoiosUtxo): boolean => (utxo.asset_list ?? []).length === 0;

/**
 * Convierte una UTxO de la dirección del script en bóveda. null si no trae un NFT de la
 * policy o si su datum no es un `VaultDatum` válido (ADA enviada a la dirección, basura).
 */
export function parseVaultUtxo(utxo: KoiosUtxo, policyId: string): OnChainVault | null {
  const nft = (utxo.asset_list ?? []).find((a) => a.policy_id === policyId && a.quantity === "1");
  const datumHex = utxo.inline_datum?.bytes;
  if (!nft || !nft.asset_name || !datumHex) return null;
  try {
    const datum = decodeVaultDatum(datumHex);
    return {
      tokenName: nft.asset_name,
      balance: lovelaceOf(utxo) / LOVELACE_PER_ADA,
      ownerKeyHash: datum.owner,
      agentKeyHash: datum.agent,
      allowedDestinations: datum.allowed,
      periodMs: datum.periodMs,
      maxSpend: datum.maxSpend / LOVELACE_PER_ADA,
      maxFee: datum.maxFee / LOVELACE_PER_ADA,
      periodEnd: datum.periodEnd,
      spent: datum.spent / LOVELACE_PER_ADA,
      utxoRef: `${utxo.tx_hash}#${utxo.tx_index}`,
    };
  } catch {
    return null;
  }
}

/** Bóvedas en la dirección del script cuyo `owner` es `ownerKeyHash`. */
export async function fetchOwnedVaults(
  scriptAddress: string,
  policyId: string,
  ownerKeyHash: string,
  fetchImpl: FetchLike = fetch,
): Promise<OnChainVault[]> {
  const utxos = await fetchAddressUtxos(scriptAddress, fetchImpl);
  return utxos
    .map((u) => parseVaultUtxo(u, policyId))
    .filter((v): v is OnChainVault => v !== null && v.ownerKeyHash === ownerKeyHash);
}

/** true si Koios ya ve la tx en un bloque. */
export async function isTxOnChain(txHash: string, fetchImpl: FetchLike = fetch): Promise<boolean> {
  const data = await postJson("/tx_status", { _tx_hashes: [txHash] }, fetchImpl);
  if (!Array.isArray(data)) return false;
  const entry: unknown = data[0];
  if (typeof entry !== "object" || entry === null) return false;
  const confirmations = (entry as Record<string, unknown>).num_confirmations;
  return typeof confirmations === "number" && confirmations > 0;
}
