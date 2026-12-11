import { z } from "zod";

// Réplica en zod de BACKEND/schemas/vault_schemas.py. Son las formas del cable (snake_case);
// la capa de datos (src/lib/data) las traduce al dominio con nombres neutrales.

const amount = z.number().nonnegative();

/** Modo de ejecución que el backend puede declarar en `execution_mode` (campo aún pedido). */
export const BACKEND_EXECUTION_MODE = {
  onchain: "onchain",
  simulation: "simulation",
} as const;

export const vaultRulesStateSchema = z.object({
  period_limit_ada: amount,
  spent_in_period_ada: amount,
  whitelisted_destinations: z.array(z.string()),
  is_revoked: z.boolean(),
  execution_mode: z
    .enum([BACKEND_EXECUTION_MODE.onchain, BACKEND_EXECUTION_MODE.simulation])
    .optional(),
});

export const BACKEND_LOG_STATUS = {
  success: "SUCCESS",
  blockedByValidator: "BLOCKED_BY_VALIDATOR",
  error: "ERROR",
} as const;

export const agentExecutionLogSchema = z.object({
  id: z.string(),
  step: z.string(),
  status: z.enum([
    BACKEND_LOG_STATUS.success,
    BACKEND_LOG_STATUS.blockedByValidator,
    BACKEND_LOG_STATUS.error,
  ]),
  amount_ada: amount,
  destination: z.string(),
  tx_hash: z.string().nullable(),
  validator_message: z.string(),
  timestamp: z.string(),
});

export const agentLogsSchema = z.array(agentExecutionLogSchema);

export const agentTaskResponseSchema = z.object({
  agent_response: z.string(),
  logs: agentLogsSchema,
});

export const agentWalletInfoSchema = z.object({
  address: z.string(),
  pub_key_hash: z.string(),
  network: z.string(),
});

// Cuerpo de error de FastAPI (HTTPException): {"detail": "..."}.
export const errorBodySchema = z.object({ detail: z.string() });

export type VaultRulesState = z.infer<typeof vaultRulesStateSchema>;
export type AgentExecutionLog = z.infer<typeof agentExecutionLogSchema>;
export type BackendExecutionMode = (typeof BACKEND_EXECUTION_MODE)[keyof typeof BACKEND_EXECUTION_MODE];
export type AgentTaskResponse = z.infer<typeof agentTaskResponseSchema>;
export type AgentWalletInfo = z.infer<typeof agentWalletInfoSchema>;
