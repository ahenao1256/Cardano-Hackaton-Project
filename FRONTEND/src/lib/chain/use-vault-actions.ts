"use client";

// Stub temporal para compilar la UI del lote 5: devuelve datos de ejemplo y promesas con
// retardo. Se reemplaza por la implementación real (Tx3 por el proxy TRP) al integrar.
import { PREPROD_EXPLORER_TX, type OnChainVault, type TxResult, type VaultActions } from "./types";

const STUB_DELAY_MS = 1_200;
const STUB_TX_HASH = "0".repeat(64);
const STUB_TOKEN_NAME = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90";

const EXAMPLE_VAULTS: OnChainVault[] = [
  {
    tokenName: STUB_TOKEN_NAME,
    balance: 48.5,
    ownerKeyHash: "11".repeat(28),
    agentKeyHash: "22".repeat(28),
    allowedDestinations: ["addr_test1vrsx0ksr6lnrnzac9rjy8n56f4c45y2p7xertlf827t7xuskynnly"],
    periodMs: 86_400_000,
    maxSpend: 20,
    maxFee: 2,
    periodEnd: 0,
    spent: 7.5,
    utxoRef: `${"ab".repeat(32)}#0`,
  },
];

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, STUB_DELAY_MS));
const stubTx = (): TxResult => ({
  txHash: STUB_TX_HASH,
  explorerUrl: `${PREPROD_EXPLORER_TX}${STUB_TX_HASH}`,
});

export function useVaultActions(): VaultActions {
  return {
    ownedVaults: EXAMPLE_VAULTS,
    isLoadingVaults: false,
    createVault: async () => {
      await wait();
      return { ...stubTx(), tokenName: STUB_TOKEN_NAME };
    },
    deposit: async () => {
      await wait();
      return stubTx();
    },
    revoke: async () => {
      await wait();
      return stubTx();
    },
  };
}
