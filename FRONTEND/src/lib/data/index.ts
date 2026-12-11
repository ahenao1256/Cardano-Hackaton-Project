import { createBackendSource } from "./backend";
import type { VaultDataSource } from "./source";

export const DATA_SOURCE_KIND = {
  backend: "backend",
  onchain: "onchain",
} as const;

/** Nombre anterior de "backend"; se acepta para no romper .env viejos. */
const LEGACY_BACKEND_KIND = "mock";

type DataSourceConfig = {
  /** Valor de NEXT_PUBLIC_DATA_SOURCE; vacío o "mock" equivalen a "backend". */
  kind: string | undefined;
  backendUrl: string;
};

export function createDataSource({ kind, backendUrl }: DataSourceConfig): VaultDataSource {
  const resolved =
    kind === undefined || kind === "" || kind === LEGACY_BACKEND_KIND ? DATA_SOURCE_KIND.backend : kind;

  if (resolved === DATA_SOURCE_KIND.backend) {
    return createBackendSource({ baseUrl: backendUrl });
  }
  if (resolved === DATA_SOURCE_KIND.onchain) {
    throw new Error(
      'NEXT_PUBLIC_DATA_SOURCE="onchain" is not available yet (phase 2: waiting for the vault contract). Use "backend".',
    );
  }
  throw new Error(
    `Unknown NEXT_PUBLIC_DATA_SOURCE="${resolved}". Expected "backend" or "onchain".`,
  );
}

/**
 * Ruta del proxy de Next hacia el backend (ver la regla `rewrites` en next.config.ts).
 * El navegador habla con su mismo origen, así que no depende del CORS del backend.
 */
export const BACKEND_PROXY_PATH = "/api/backend";

let cached: VaultDataSource | null = null;

/** Origen de datos de la app. Se crea perezosamente para no fallar al importar. */
export function getDataSource(): VaultDataSource {
  cached ??= createDataSource({
    kind: process.env.NEXT_PUBLIC_DATA_SOURCE,
    backendUrl: BACKEND_PROXY_PATH,
  });
  return cached;
}

export type { VaultDataSource } from "./source";
export * from "./types";
export {
  EXECUTION_MODE,
  isSimulatedTxHash,
  resolveExecutionMode,
  type ExecutionMode,
  type ReportedExecutionMode,
} from "./execution-mode";
export { DATA_ERROR, DataSourceError, isDataSourceError, type DataErrorCode } from "./errors";
