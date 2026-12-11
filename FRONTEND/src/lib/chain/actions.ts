// Las tres acciones del dueño (crear, depositar, revocar) sin React: arman la tx con Tx3 por
// el proxy TRP, la firman con la wallet CIP-30, la envían y esperan la confirmación.
// Lógica adaptada de off-chain/src/cli.ts (create, depositTo, revoke).

import { CHAIN_ERROR, ChainError, PREPROD_EXPLORER_TX, type CreateVaultParams, type OnChainVault, type TxResult } from "./types";
import { paymentKeyHashOf, toPlutusAddress, type PlutusAddress } from "./address";
import { toChainError } from "./errors";
import { fetchAddressUtxos, fetchOwnedVaults, isPureAda, isTxOnChain, lovelaceOf, type FetchLike, type KoiosUtxo } from "./koios";
import { vaultTokenName } from "./token-name";
import { CONFIRM_POLL, TX_NAME, vaultClient, type CreateVaultArgs } from "./tx3-client";
import type { VaultScript } from "./vault-script";
import { walletParty, type Cip30Api } from "./wallet-signer";
import type { TxBuilder } from "tx3-sdk";

const LOVELACE_PER_ADA = 1_000_000;
/** Colateral que pide cada tx del protocolo (spec §4). */
export const COLLATERAL_LOVELACE = 5_000_000;
/** Margen de la semilla sobre el depósito: comisión (~1,83 tADA en Demeter) + cambio mínimo. */
export const SEED_MARGIN_LOVELACE = 3_000_000;
const KEY_HASH = /^[0-9a-f]{56}$/;

export interface ChainContext {
  api: Cip30Api;
  script: VaultScript;
  trpEndpoint: string;
  fetchImpl?: FetchLike;
  /** Espera entre sondeos a Koios tras la confirmación (ms). */
  koiosPollMs?: number;
}

export function adaToLovelace(ada: number, what: string): number {
  if (!Number.isFinite(ada) || ada < 0) throw new ChainError(CHAIN_ERROR.unknown, `${what} must be a non-negative amount`);
  return Math.round(ada * LOVELACE_PER_ADA);
}

export function explorerUrl(txHash: string): string {
  return PREPROD_EXPLORER_TX + txHash;
}

/**
 * Elige la UTxO semilla: la más grande que cubra depósito + margen y deje aparte otra UTxO
 * solo-ADA de al menos 5 tADA para el colateral (el TRP lo toma aparte de los inputs).
 */
export function pickSeed(utxos: KoiosUtxo[], depositLovelace: number): KoiosUtxo {
  const needed = depositLovelace + SEED_MARGIN_LOVELACE;
  const bySize = [...utxos].sort((a, b) => lovelaceOf(b) - lovelaceOf(a));
  const bigEnough = bySize.filter((u) => lovelaceOf(u) >= needed);
  if (bigEnough.length === 0) {
    throw new ChainError(
      CHAIN_ERROR.insufficientFunds,
      `no UTxO at the owner address holds ${needed / LOVELACE_PER_ADA} tADA (deposit + fees)`,
    );
  }
  const isCollateral = (u: KoiosUtxo) => isPureAda(u) && lovelaceOf(u) >= COLLATERAL_LOVELACE;
  const seed = bigEnough.find((s) => bySize.some((u) => u !== s && isCollateral(u)));
  if (!seed) {
    throw new ChainError(
      CHAIN_ERROR.noCollateral,
      "the owner address needs a separate ADA-only UTxO of at least 5 tADA for collateral",
    );
  }
  return seed;
}

export function validateCreateParams(params: CreateVaultParams): { allowed: PlutusAddress[] } {
  const fail = (message: string): never => {
    throw new ChainError(CHAIN_ERROR.unknown, message);
  };
  if (!KEY_HASH.test(params.agentKeyHash)) fail("agentKeyHash must be 28 bytes of lowercase hex");
  if (params.allowedDestinations.length === 0) fail("at least one allowed destination is required");
  if (!Number.isInteger(params.periodMs) || params.periodMs <= 0) fail("periodMs must be a positive integer");
  if (!(params.maxFee > 0)) fail("maxFee must be greater than zero");
  if (!(params.deposit > 0)) fail("deposit must be greater than zero");
  if (!(params.maxSpend >= 0)) fail("maxSpend must not be negative");
  const allowed = params.allowedDestinations.map((address) => {
    try {
      return toPlutusAddress(address.trim());
    } catch (cause) {
      throw new ChainError(CHAIN_ERROR.unknown, `invalid allowed destination ${address}: ${String(cause)}`);
    }
  });
  return { allowed };
}

/** Resuelve, firma, envía y espera la confirmación. Devuelve el hash. */
async function submitAndConfirm(builder: TxBuilder, ctx: ChainContext): Promise<string> {
  let hash: string;
  let confirm: () => Promise<unknown>;
  try {
    const submitted = await (await (await builder.resolve()).sign()).submit();
    hash = submitted.hash;
    confirm = () => submitted.waitForConfirmed(CONFIRM_POLL);
  } catch (error) {
    throw toChainError(error);
  }
  try {
    await confirm();
  } catch (error) {
    // Ya se envió: se da el hash para revisarlo en el explorador antes de reintentar.
    throw new ChainError(
      CHAIN_ERROR.network,
      `tx ${hash} was submitted but its confirmation failed (${toChainError(error).message}); check it on the explorer before retrying`,
    );
  }
  await waitForKoios(hash, ctx);
  return hash;
}

/** Espera (best effort, ~60 s) a que Koios vea la tx, para que el refetch ya traiga el estado nuevo. */
async function waitForKoios(hash: string, ctx: ChainContext): Promise<void> {
  const delay = ctx.koiosPollMs ?? 3_000;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      if (await isTxOnChain(hash, ctx.fetchImpl)) return;
    } catch {
      // Koios caído no invalida la tx: el refetch periódico la recogerá.
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function ownerParty(ctx: ChainContext) {
  try {
    if ((await ctx.api.getNetworkId()) !== 0) throw new ChainError(CHAIN_ERROR.noWallet, "the wallet is not on a testnet");
    const { party, address } = await walletParty(ctx.api);
    return { party, address, keyHash: paymentKeyHashOf(address) };
  } catch (error) {
    throw toChainError(error);
  }
}

/** La bóveda `tokenName` si es del dueño; lanza si no existe o es de otro. */
async function requireOwnedVault(ctx: ChainContext, ownerKeyHash: string, tokenName: string): Promise<OnChainVault> {
  let vaults: OnChainVault[];
  try {
    vaults = await fetchOwnedVaults(ctx.script.address, ctx.script.hash, ownerKeyHash, ctx.fetchImpl);
  } catch (error) {
    throw toChainError(error);
  }
  const vault = vaults.find((v) => v.tokenName === tokenName);
  if (!vault) throw new ChainError(CHAIN_ERROR.unknown, `vault ${tokenName} was not found or is not owned by this wallet`);
  return vault;
}

export async function createVaultTx(ctx: ChainContext, params: CreateVaultParams): Promise<TxResult & { tokenName: string }> {
  const { allowed } = validateCreateParams(params);
  const depositLovelace = adaToLovelace(params.deposit, "deposit");
  const owner = await ownerParty(ctx);

  let utxos: KoiosUtxo[];
  try {
    utxos = await fetchAddressUtxos(owner.address, ctx.fetchImpl);
  } catch (error) {
    throw toChainError(error);
  }
  const seed = pickSeed(utxos, depositLovelace);
  const tokenName = vaultTokenName(seed.tx_hash, seed.tx_index);

  const args: CreateVaultArgs = {
    seed: `${seed.tx_hash}#${seed.tx_index}`,
    seed_tx: seed.tx_hash,
    seed_ix: seed.tx_index,
    token_name: tokenName,
    owner_key: owner.keyHash,
    agent_key: params.agentKeyHash,
    allowed,
    period_ms: params.periodMs,
    max_spend: adaToLovelace(params.maxSpend, "maxSpend"),
    max_fee: adaToLovelace(params.maxFee, "maxFee"),
    deposit: depositLovelace,
  };
  const builder = vaultClient(ctx.trpEndpoint, ctx.script, owner.party).tx(TX_NAME.createVault).args(args);
  const txHash = await submitAndConfirm(builder, ctx);
  return { txHash, explorerUrl: explorerUrl(txHash), tokenName };
}

export async function depositTx(ctx: ChainContext, tokenName: string, amountAda: number): Promise<TxResult> {
  const amount = adaToLovelace(amountAda, "amount");
  if (amount <= 0) throw new ChainError(CHAIN_ERROR.unknown, "amount must be greater than zero");
  const owner = await ownerParty(ctx);
  await requireOwnedVault(ctx, owner.keyHash, tokenName);
  const builder = vaultClient(ctx.trpEndpoint, ctx.script, owner.party)
    .tx(TX_NAME.deposit)
    .args({ token_name: tokenName, amount });
  const txHash = await submitAndConfirm(builder, ctx);
  return { txHash, explorerUrl: explorerUrl(txHash) };
}

export async function revokeTx(ctx: ChainContext, tokenName: string): Promise<TxResult> {
  const owner = await ownerParty(ctx);
  await requireOwnedVault(ctx, owner.keyHash, tokenName);
  const builder = vaultClient(ctx.trpEndpoint, ctx.script, owner.party)
    .tx(TX_NAME.revoke)
    .args({ token_name: tokenName });
  const txHash = await submitAndConfirm(builder, ctx);
  return { txHash, explorerUrl: explorerUrl(txHash) };
}
