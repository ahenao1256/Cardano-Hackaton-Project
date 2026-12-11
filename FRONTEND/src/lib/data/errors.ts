export const DATA_ERROR = {
  /** No hubo respuesta: el backend está caído o no se alcanza. */
  network: "network",
  /** Respondió con un código distinto de 2xx. */
  http: "http",
  /** Respondió 2xx, pero el cuerpo no tiene la forma esperada. */
  invalidResponse: "invalid_response",
  /** La operación aún no existe en este origen de datos. */
  notImplemented: "not_implemented",
} as const;

export type DataErrorCode = (typeof DATA_ERROR)[keyof typeof DATA_ERROR];

type DataSourceErrorOptions = {
  status?: number | null;
  detail?: string | null;
  cause?: unknown;
};

export class DataSourceError extends Error {
  readonly code: DataErrorCode;
  readonly status: number | null;
  readonly detail: string | null;

  constructor(code: DataErrorCode, message: string, options: DataSourceErrorOptions = {}) {
    super(message, { cause: options.cause });
    this.name = "DataSourceError";
    this.code = code;
    this.status = options.status ?? null;
    this.detail = options.detail ?? null;
  }
}

export function isDataSourceError(error: unknown): error is DataSourceError {
  return error instanceof DataSourceError;
}
