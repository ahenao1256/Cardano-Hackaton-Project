// Contrato entre la capa on-chain (crear, depositar y revocar firmando con la wallet)
// y la UI. La UI solo depende de estos tipos y de `useVaultActions()`; la
// implementación vive en src/lib/chain/ y usa Tx3 por el proxy TRP del backend.

/** Una bóveda leída de la cadena (UTxO con el NFT de la bóveda). Montos en tADA. */
export type OnChainVault = {
  /** Nombre del NFT en hex: identifica la bóveda. */
  tokenName: string;
  /** Saldo de la UTxO de la bóveda. */
  balance: number;
  ownerKeyHash: string;
  agentKeyHash: string;
  /** Direcciones bech32 que el agente puede pagar. */
  allowedDestinations: string[];
  periodMs: number;
  maxSpend: number;
  maxFee: number;
  /** Fin del periodo al que pertenece `spent` (POSIX ms); 0 antes del primer pago. */
  periodEnd: number;
  spent: number;
  /** Referencia de la UTxO actual (`txHash#index`). */
  utxoRef: string;
};

export type CreateVaultParams = {
  /** Key hash del agente (el del backend: `GET /api/wallet/agent-info`). */
  agentKeyHash: string;
  allowedDestinations: string[];
  /** Tope por periodo en tADA (incluye la comisión máxima de cada pago). */
  maxSpend: number;
  /** Duración del periodo en ms (p. ej. 86_400_000 = un día). */
  periodMs: number;
  /** Comisión máxima por pago del agente, en tADA (2 por defecto en preprod). */
  maxFee: number;
  /** Depósito inicial en tADA. */
  deposit: number;
};

export type TxResult = {
  txHash: string;
  /** Enlace al explorador de preprod. */
  explorerUrl: string;
};

/** Lo que expone `useVaultActions()` a la UI. */
export interface VaultActions {
  /** Bóvedas cuyo owner es la wallet conectada (vacío si no hay wallet). */
  ownedVaults: OnChainVault[];
  isLoadingVaults: boolean;
  createVault(params: CreateVaultParams): Promise<TxResult & { tokenName: string }>;
  deposit(tokenName: string, amountAda: number): Promise<TxResult>;
  revoke(tokenName: string): Promise<TxResult>;
}

export const CHAIN_ERROR = {
  /** No hay wallet conectada o no está en preprod. */
  noWallet: "noWallet",
  /** El usuario rechazó la firma en la wallet. */
  rejected: "rejected",
  /** La wallet no tiene una UTxO de colateral (>= 5 tADA) aparte de los fondos. */
  noCollateral: "noCollateral",
  insufficientFunds: "insufficientFunds",
  /** El validador rechazó la transacción. */
  scriptFailure: "scriptFailure",
  /** El proxy TRP o la red no respondieron. */
  network: "network",
  unknown: "unknown",
} as const;
export type ChainErrorCode = (typeof CHAIN_ERROR)[keyof typeof CHAIN_ERROR];

export class ChainError extends Error {
  constructor(
    readonly code: ChainErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "ChainError";
  }
}

export const PREPROD_EXPLORER_TX = "https://preprod.cardanoscan.io/transaction/";
