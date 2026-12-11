import type {
  AgentLog,
  AgentTaskInput,
  AgentTaskResult,
  AgentWallet,
  CreateVaultInput,
  DepositInput,
  Vault,
} from "./types";

/**
 * Contrato que cumple cualquier origen de datos de la bóveda (el backend hoy,
 * on-chain en la Fase 2). La UI solo habla con esta interfaz.
 */
export interface VaultDataSource {
  getVault(): Promise<Vault>;
  /** Logs del agente, el más reciente primero. */
  getLogs(): Promise<AgentLog[]>;
  getAgentWallet(): Promise<AgentWallet>;
  runAgentTask(input: AgentTaskInput): Promise<AgentTaskResult>;
  createVault(input: CreateVaultInput): Promise<Vault>;
  deposit(input: DepositInput): Promise<Vault>;
  revoke(): Promise<Vault>;
  /**
   * Reinicia el gasto del periodo y borra los logs. Solo existe en orígenes de demostración
   * (el backend; en modo real solo limpia los logs); un origen on-chain no lo implementa.
   */
  resetDemo?(): Promise<Vault>;
}
