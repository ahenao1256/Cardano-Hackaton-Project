import type { ReportedExecutionMode } from "./execution-mode";

// Tipos del dominio con nombres neutrales. Los montos van en tADA (unidad de preprod),
// sin importar cómo los nombre el adaptador de origen.

export type Vault = {
  periodLimit: number;
  spentInPeriod: number;
  allowedDestinations: string[];
  isRevoked: boolean;
  /** Modo declarado por el origen, si lo declara; si falta, la UI lo infiere de los logs. */
  executionMode?: ReportedExecutionMode;
};

export const PAYMENT_STATUS = {
  approved: "approved",
  blocked: "blocked",
  error: "error",
} as const;

export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export type AgentLog = {
  id: string;
  step: string;
  status: PaymentStatus;
  amount: number;
  destination: string;
  txHash: string | null;
  validatorMessage: string;
  /** Fecha ISO 8601 tal como llega del origen. */
  timestamp: string;
  /** true si hay hash y es simulado: no existe en la cadena (con txHash null es false). */
  simulated: boolean;
};

export type AgentWallet = {
  address: string;
  pubKeyHash: string;
  network: string;
};

export type AgentTaskInput = {
  prompt: string;
  simulateAttack: boolean;
};

export type AgentTaskResult = {
  agentResponse: string;
  logs: AgentLog[];
};

export type CreateVaultInput = {
  periodLimit: number;
  allowedDestinations: string[];
  initialDeposit: number;
};

export type DepositInput = {
  amount: number;
};
