"use client";

import { NETWORK_KIND, WALLET_STATUS, useCardanoWallet } from "@/lib/wallet";

export const WALLET_GATE = {
  /** El motor de la wallet aún no carga o está reconectando. */
  pending: "pending",
  disconnected: "disconnected",
  wrongNetwork: "wrongNetwork",
  ready: "ready",
} as const;
export type WalletGate = (typeof WALLET_GATE)[keyof typeof WALLET_GATE];

/** Resume si la wallet conectada puede firmar transacciones de la bóveda en preprod. */
export function useWalletGate(): WalletGate {
  const wallet = useCardanoWallet();
  if (!wallet.ready || wallet.status === WALLET_STATUS.connecting) return WALLET_GATE.pending;
  if (wallet.status !== WALLET_STATUS.connected || wallet.address === null) return WALLET_GATE.disconnected;
  if (wallet.network === NETWORK_KIND.mainnet) return WALLET_GATE.wrongNetwork;
  return WALLET_GATE.ready;
}
