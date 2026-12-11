"use client";

// Hook de la capa on-chain: lista las bóvedas del dueño conectado (Koios) y expone crear,
// depositar y revocar firmando con su wallet. Tras cada tx confirmada refresca las bóvedas.

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { NETWORK_KIND, WALLET_STATUS, useCardanoWallet } from "@/lib/wallet";
import { createVaultTx, depositTx, revokeTx, type ChainContext } from "./actions";
import { paymentKeyHashOf } from "./address";
import { enableWallet } from "./cip30";
import { fetchOwnedVaults } from "./koios";
import { CHAIN_ERROR, ChainError, type CreateVaultParams, type OnChainVault, type VaultActions } from "./types";
import { getVaultScript } from "./vault-script";

/**
 * Proxy TRP del backend a través del rewrite de Next (`/api/backend/*` ->
 * `${NEXT_PUBLIC_BACKEND_URL}/*`, ver next.config.ts): mismo origen, sin CORS y sin llaves
 * en el navegador. Termina en `POST ${NEXT_PUBLIC_BACKEND_URL}/api/trp`.
 */
export const TRP_ENDPOINT = "/api/backend/api/trp";

/** Las bóvedas cambian solo con una tx (un bloque cada ~20 s): no hace falta sondear más rápido. */
const VAULTS_REFETCH_MS = 20_000;

export const chainQueryKeys = {
  all: ["chain"] as const,
  ownedVaults: (ownerKeyHash: string | null) => ["chain", "owned-vaults", ownerKeyHash] as const,
};

const EMPTY: OnChainVault[] = [];

function ownerKeyHashOf(address: string | null): string | null {
  if (address === null) return null;
  try {
    return paymentKeyHashOf(address);
  } catch {
    return null;
  }
}

export function useVaultActions(): VaultActions {
  const wallet = useCardanoWallet();
  const queryClient = useQueryClient();
  const script = getVaultScript();

  const connected = wallet.status === WALLET_STATUS.connected && wallet.network === NETWORK_KIND.testnet;
  const ownerKeyHash = connected ? ownerKeyHashOf(wallet.address) : null;

  const vaultsQuery = useQuery({
    queryKey: chainQueryKeys.ownedVaults(ownerKeyHash),
    queryFn: () => {
      if (script === null || ownerKeyHash === null) return EMPTY;
      return fetchOwnedVaults(script.address, script.hash, ownerKeyHash);
    },
    enabled: script !== null && ownerKeyHash !== null,
    refetchInterval: VAULTS_REFETCH_MS,
    retry: 1,
  });

  const walletId = wallet.walletId;

  const context = useCallback(async (): Promise<ChainContext> => {
    if (!connected || walletId === null) {
      throw new ChainError(CHAIN_ERROR.noWallet, "connect a wallet on preprod first");
    }
    if (script === null) {
      throw new ChainError(CHAIN_ERROR.unknown, "the agent_vault blueprint is missing; run the on-chain build");
    }
    const api = await enableWallet(walletId);
    return { api, script, trpEndpoint: TRP_ENDPOINT };
  }, [connected, walletId, script]);

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: chainQueryKeys.all }),
    [queryClient],
  );

  /** Corre la acción y refresca bóvedas y saldo, también si falló tras enviarse. */
  const run = useCallback(
    async <T>(action: (ctx: ChainContext) => Promise<T>): Promise<T> => {
      const ctx = await context();
      try {
        return await action(ctx);
      } finally {
        await Promise.all([refresh(), wallet.refreshBalance()]);
      }
    },
    [context, refresh, wallet],
  );

  const createVault = useCallback(
    (params: CreateVaultParams) => run((ctx) => createVaultTx(ctx, params)),
    [run],
  );
  const deposit = useCallback(
    (tokenName: string, amountAda: number) => run((ctx) => depositTx(ctx, tokenName, amountAda)),
    [run],
  );
  const revoke = useCallback((tokenName: string) => run((ctx) => revokeTx(ctx, tokenName)), [run]);

  return useMemo<VaultActions>(
    () => ({
      ownedVaults: ownerKeyHash === null ? EMPTY : (vaultsQuery.data ?? EMPTY),
      isLoadingVaults: ownerKeyHash !== null && script !== null && vaultsQuery.isPending,
      createVault,
      deposit,
      revoke,
    }),
    [ownerKeyHash, script, vaultsQuery.data, vaultsQuery.isPending, createVault, deposit, revoke],
  );
}
