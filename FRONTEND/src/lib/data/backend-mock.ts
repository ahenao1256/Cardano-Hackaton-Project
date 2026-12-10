import type { z } from "zod";
import {
  BACKEND_LOG_STATUS,
  agentLogsSchema,
  agentTaskResponseSchema,
  agentWalletInfoSchema,
  errorBodySchema,
  vaultRulesStateSchema,
  type AgentExecutionLog,
  type VaultRulesState,
} from "../api/schemas";
import { DATA_ERROR, DataSourceError } from "./errors";
import type { VaultDataSource } from "./source";
import { PAYMENT_STATUS, type AgentLog, type PaymentStatus, type Vault } from "./types";

type BackendMockOptions = {
  /** Base del backend, p. ej. "/api/backend" (proxy de Next) o "http://localhost:8000". */
  baseUrl: string;
  fetchImpl?: typeof fetch;
};

const STATUS_MAP: Record<AgentExecutionLog["status"], PaymentStatus> = {
  [BACKEND_LOG_STATUS.success]: PAYMENT_STATUS.approved,
  [BACKEND_LOG_STATUS.blockedByValidator]: PAYMENT_STATUS.blocked,
  [BACKEND_LOG_STATUS.error]: PAYMENT_STATUS.error,
};

function toVault(state: VaultRulesState): Vault {
  return {
    periodLimit: state.period_limit_ada,
    spentInPeriod: state.spent_in_period_ada,
    allowedDestinations: state.whitelisted_destinations,
    isRevoked: state.is_revoked,
  };
}

function toAgentLog(log: AgentExecutionLog): AgentLog {
  return {
    id: log.id,
    step: log.step,
    status: STATUS_MAP[log.status],
    amount: log.amount_ada,
    destination: log.destination,
    txHash: log.tx_hash,
    validatorMessage: log.validator_message,
    timestamp: log.timestamp,
    // El backend simula los pagos: sus tx_hash no existen en preprod.
    simulated: true,
  };
}

function notImplemented(operation: string): Promise<never> {
  return Promise.reject(
    new DataSourceError(
      DATA_ERROR.notImplemented,
      `${operation} is not available in the backend mock yet`,
    ),
  );
}

/** Adaptador HTTP al backend FastAPI (Fase 1: todo simulado en el servidor). */
export function createBackendMockSource({
  baseUrl,
  fetchImpl = fetch,
}: BackendMockOptions): VaultDataSource {
  const base = baseUrl.replace(/\/+$/, "");

  async function request<S extends z.ZodType>(
    path: string,
    schema: S,
    init?: RequestInit,
  ): Promise<z.infer<S>> {
    let response: Response;
    try {
      response = await fetchImpl(`${base}${path}`, {
        ...init,
        headers: { Accept: "application/json", ...init?.headers },
      });
    } catch (cause) {
      throw new DataSourceError(DATA_ERROR.network, `Backend unreachable: ${path}`, { cause });
    }

    const body: unknown = await response.json().catch(() => undefined);

    if (!response.ok) {
      const parsedError = errorBodySchema.safeParse(body);
      throw new DataSourceError(DATA_ERROR.http, `Backend answered ${response.status}: ${path}`, {
        status: response.status,
        detail: parsedError.success ? parsedError.data.detail : null,
      });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new DataSourceError(DATA_ERROR.invalidResponse, `Unexpected response shape: ${path}`, {
        status: response.status,
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  return {
    async getVault() {
      return toVault(await request("/api/agent/vault-state", vaultRulesStateSchema));
    },
    async getLogs() {
      return (await request("/api/agent/logs", agentLogsSchema)).map(toAgentLog);
    },
    async getAgentWallet() {
      const info = await request("/api/wallet/agent-info", agentWalletInfoSchema);
      return { address: info.address, pubKeyHash: info.pub_key_hash, network: info.network };
    },
    async runAgentTask({ prompt, simulateAttack }) {
      const result = await request("/api/agent/execute", agentTaskResponseSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, simulate_attack: simulateAttack }),
      });
      return { agentResponse: result.agent_response, logs: result.logs.map(toAgentLog) };
    },
    async resetDemo() {
      return toVault(
        await request("/api/agent/reset-demo", vaultRulesStateSchema, { method: "POST" }),
      );
    },
    createVault: () => notImplemented("createVault"),
    deposit: () => notImplemented("deposit"),
    revoke: () => notImplemented("revoke"),
  };
}
