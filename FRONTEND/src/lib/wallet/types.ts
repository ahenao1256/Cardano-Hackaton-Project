// Tipos propios de la billetera. La UI depende solo de esto, no de Mesh: cambiar el
// motor (p. ej. al plan B con BrowserWallet de @meshsdk/core) no toca los componentes.

export const WALLET_STATUS = {
  disconnected: "disconnected",
  connecting: "connecting",
  connected: "connected",
  error: "error",
} as const;
export type WalletStatus = (typeof WALLET_STATUS)[keyof typeof WALLET_STATUS];

export const NETWORK_KIND = {
  testnet: "testnet",
  mainnet: "mainnet",
  unknown: "unknown",
} as const;
export type NetworkKind = (typeof NETWORK_KIND)[keyof typeof NETWORK_KIND];

export const WALLET_ERROR = {
  rejected: "rejected",
  unavailable: "unavailable",
  unknown: "unknown",
} as const;
export type WalletErrorCode = (typeof WALLET_ERROR)[keyof typeof WALLET_ERROR];

/** Billetera CIP-30 inyectada en `window.cardano`. */
export interface InstalledWallet {
  id: string;
  name: string;
  /** Data URI o URL del ícono que publica la propia extensión. */
  icon: string;
}

/** Foto del estado que publica el motor de billetera. */
export interface WalletSnapshot {
  /** false mientras el motor (que solo corre en el navegador) no ha cargado. */
  ready: boolean;
  status: WalletStatus;
  wallets: InstalledWallet[];
  walletId: string | null;
  address: string | null;
  networkId: number | null;
  lovelace: bigint | null;
  error: WalletErrorCode | null;
}

export interface WalletActions {
  connect: (walletId: string) => Promise<void>;
  disconnect: () => void;
  refreshWallets: () => void;
  refreshBalance: () => Promise<void>;
}

/** Lo que expone `useCardanoWallet()` a la UI. */
export interface CardanoWallet extends WalletSnapshot, WalletActions {
  network: NetworkKind;
  walletName: string | null;
}

/** Contrato de cualquier motor de billetera (Mesh React hoy; BrowserWallet si hay plan B). */
export interface WalletEngineProps {
  onSnapshot: (snapshot: WalletSnapshot) => void;
  onActions: (actions: WalletActions) => void;
}

export const INITIAL_SNAPSHOT: WalletSnapshot = {
  ready: false,
  status: WALLET_STATUS.disconnected,
  wallets: [],
  walletId: null,
  address: null,
  networkId: null,
  lovelace: null,
  error: null,
};
