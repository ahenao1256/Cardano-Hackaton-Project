import { createBackendMockSource } from "./backend-mock";
import type { VaultDataSource } from "./source";

export const DATA_SOURCE_KIND = {
  mock: "mock",
  onchain: "onchain",
} as const;

type DataSourceConfig = {
  /** Valor de NEXT_PUBLIC_DATA_SOURCE; vacío equivale a "mock". */
  kind: string | undefined;
  backendUrl: string;
};

export function createDataSource({ kind, backendUrl }: DataSourceConfig): VaultDataSource {
  const resolved = kind === undefined || kind === "" ? DATA_SOURCE_KIND.mock : kind;

  if (resolved === DATA_SOURCE_KIND.mock) {
    return createBackendMockSource({ baseUrl: backendUrl });
  }
  if (resolved === DATA_SOURCE_KIND.onchain) {
    throw new Error(
      'NEXT_PUBLIC_DATA_SOURCE="onchain" is not available yet (phase 2: waiting for the vault contract). Use "mock".',
    );
  }
  throw new Error(
    `Unknown NEXT_PUBLIC_DATA_SOURCE="${resolved}". Expected "mock" or "onchain".`,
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
export { DATA_ERROR, DataSourceError, isDataSourceError, type DataErrorCode } from "./errors";
