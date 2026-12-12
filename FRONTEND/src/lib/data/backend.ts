import type { z } from "zod";
import {
  BACKEND_EXECUTION_MODE,
  BACKEND_LOG_STATUS,
  agentLogsSchema,
  agentTaskResponseSchema,
  agentWalletInfoSchema,
  errorBodySchema,
  vaultRulesStateSchema,
  type AgentExecutionLog,
  type BackendExecutionMode,
  type VaultRulesState,
} from "../api/schemas";
import { DATA_ERROR, DataSourceError } from "./errors";
import { EXECUTION_MODE, isSimulatedTxHash, type ReportedExecutionMode } from "./execution-mode";
import type { VaultDataSource } from "./source";
import { PAYMENT_STATUS, type AgentLog, type PaymentStatus, type Vault } from "./types";

type BackendSourceOptions = {
  /** Base del backend, p. ej. "/api/backend" (proxy de Next) o "http://localhost:8000". */
  baseUrl: string;
  fetchImpl?: typeof fetch;
};

const STATUS_MAP: Record<AgentExecutionLog["status"], PaymentStatus> = {
  [BACKEND_LOG_STATUS.success]: PAYMENT_STATUS.approved,
  [BACKEND_LOG_STATUS.blockedByValidator]: PAYMENT_STATUS.blocked,
  [BACKEND_LOG_STATUS.error]: PAYMENT_STATUS.error,
};

const REPORTED_MODE_MAP: Record<BackendExecutionMode, ReportedExecutionMode> = {
  [BACKEND_EXECUTION_MODE.onchain]: EXECUTION_MODE.live,
  [BACKEND_EXECUTION_MODE.simulation]: EXECUTION_MODE.simulation,
};

function toVault(state: VaultRulesState): Vault {
  const vault: Vault = {
    periodLimit: state.period_limit_ada,
    spentInPeriod: state.spent_in_period_ada,
    allowedDestinations: state.whitelisted_destinations,
    isRevoked: state.is_revoked,
  };
  // Campo opcional: los backends que aún no lo exponen dejan el modo a la inferencia por logs.
  if (state.execution_mode !== undefined) {
    vault.executionMode = REPORTED_MODE_MAP[state.execution_mode];
  }
  return vault;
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
    // En modo real el backend devuelve el hash de preprod; en simulación, uno inventado.
    simulated: log.tx_hash !== null && isSimulatedTxHash(log.tx_hash),
  };
}

function notImplemented(operation: string): Promise<never> {
  return Promise.reject(
    new DataSourceError(
      DATA_ERROR.notImplemented,
      `${operation} is not available in the backend source yet`,
    ),
  );
}

/**
 * Adaptador HTTP al backend FastAPI. El backend decide si los pagos son reales en preprod
 * (USE_ONCHAIN_TX3=True) o simulados; este adaptador solo traduce sus respuestas.
 */
export function createBackendSource({
  baseUrl,
  fetchImpl = fetch,
}: BackendSourceOptions): VaultDataSource {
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
      // En el ataque simulado se salta el LLM: con Gemini el agente paga primero la
      // tarea legítima y la transferencia maliciosa choca con la UTxO de la bóveda
      // aún sin confirmar (ERROR), así que el validador nunca llega a rechazarla.
      const body = simulateAttack
        ? { prompt, simulate_attack: true, use_real_llm: false }
        : { prompt, simulate_attack: false };
      const result = await request("/api/agent/execute", agentTaskResponseSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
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
