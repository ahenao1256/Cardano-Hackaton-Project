import { z } from "zod";
import type { CreateVaultParams } from "../chain/types";
import { bech32Prefix } from "./bech32";

// Validación y conversión de unidades del formulario "Crear bóveda". Los campos llegan como
// texto (lo que escribe el usuario) y salen como CreateVaultParams (tADA y ms).

export const PERIOD_UNIT = {
  hour: "hour",
  day: "day",
  week: "week",
} as const;
export type PeriodUnit = (typeof PERIOD_UNIT)[keyof typeof PERIOD_UNIT];

const HOUR_MS = 3_600_000;
export const PERIOD_MS: Record<PeriodUnit, number> = {
  [PERIOD_UNIT.hour]: HOUR_MS,
  [PERIOD_UNIT.day]: 24 * HOUR_MS,
  [PERIOD_UNIT.week]: 7 * 24 * HOUR_MS,
};

export function periodToMs(unit: PeriodUnit): number {
  return PERIOD_MS[unit];
}

/** Unidad que corresponde exactamente a un periodo en ms; null si es otra duración. */
export function periodUnitOf(periodMs: number): PeriodUnit | null {
  const units = Object.values(PERIOD_UNIT);
  return units.find((unit) => PERIOD_MS[unit] === periodMs) ?? null;
}

/** Horas de un periodo, para mostrar las duraciones que no son hora, día ni semana. */
export function periodHours(periodMs: number): number {
  return Math.round((periodMs / HOUR_MS) * 100) / 100;
}

/** Comisión máxima por defecto en preprod (spec §3: un pago cuesta ~1,83 tADA allí). */
export const DEFAULT_MAX_FEE_ADA = 2;
/** Colateral que la wallet del dueño necesita aparte del depósito (spec §4). */
export const COLLATERAL_ADA = 5;
/** Mínimo para que la UTxO de la bóveda (NFT + datum) supere el mínimo del ledger. */
export const MIN_DEPOSIT_ADA = 2;
/** Tope de destinos: cada uno ocupa espacio en el datum y encarece cada transacción. */
export const MAX_DESTINATIONS = 10;
/** Servicio demo que el agente del backend paga en preprod. */
export const DEMO_SERVICE_ADDRESS = "addr_test1vrsx0ksr6lnrnzac9rjy8n56f4c45y2p7xertlf827t7xuskynnly";

const LOVELACE_DECIMALS = 6;
const ADA_INPUT = new RegExp(`^\\d+(?:[.,]\\d{1,${LOVELACE_DECIMALS}})?$`);
const KEY_HASH = /^[0-9a-f]{56}$/;

/**
 * Convierte el texto de un monto en tADA a número. Acepta coma o punto decimal y hasta 6
 * decimales (la precisión del lovelace). Devuelve null si el texto no es un monto.
 */
export function parseAdaAmount(input: string): number | null {
  const value = input.trim();
  if (!ADA_INPUT.test(value)) return null;
  return Number(value.replace(",", "."));
}

/** tADA a lovelace, redondeando para absorber el error de coma flotante (1,1 → 1 100 000). */
export function adaToLovelace(ada: number): bigint {
  return BigInt(Math.round(ada * 10 ** LOVELACE_DECIMALS));
}

/** true si es una address bech32 válida de testnet (`addr_test1…`, checksum incluido). */
export function isTestnetAddress(address: string): boolean {
  return bech32Prefix(address) === "addr_test";
}

/** Códigos de error del formulario; la UI los traduce en `vaultActions.validation.*`. */
export const FORM_ERROR = {
  required: "required",
  invalidKeyHash: "invalidKeyHash",
  invalidAddress: "invalidAddress",
  mainnetAddress: "mainnetAddress",
  duplicateAddress: "duplicateAddress",
  noDestinations: "noDestinations",
  tooManyDestinations: "tooManyDestinations",
  invalidAmount: "invalidAmount",
  notPositive: "notPositive",
  limitBelowFee: "limitBelowFee",
  depositTooLow: "depositTooLow",
} as const;
export type FormErrorCode = (typeof FORM_ERROR)[keyof typeof FORM_ERROR];

export type CreateVaultFormValues = {
  agentKeyHash: string;
  destinations: string[];
  maxSpend: string;
  periodUnit: PeriodUnit;
  maxFee: string;
  deposit: string;
};

/** Campo con error: los destinos van como `destinations.<índice>`. */
export type FormField =
  | "agentKeyHash"
  | "destinations"
  | `destinations.${number}`
  | "maxSpend"
  | "maxFee"
  | "deposit";

export type FormErrors = Partial<Record<FormField, FormErrorCode>>;

const amountField = z
  .string()
  .trim()
  .min(1, FORM_ERROR.required)
  .transform((value, ctx) => {
    const amount = parseAdaAmount(value);
    if (amount === null) {
      ctx.addIssue({ code: "custom", message: FORM_ERROR.invalidAmount });
      return z.NEVER;
    }
    if (amount <= 0) {
      ctx.addIssue({ code: "custom", message: FORM_ERROR.notPositive });
      return z.NEVER;
    }
    return amount;
  });

const destinationField = z
  .string()
  .trim()
  .min(1, FORM_ERROR.required)
  .superRefine((value, ctx) => {
    if (isTestnetAddress(value)) return;
    const prefix = bech32Prefix(value);
    ctx.addIssue({
      code: "custom",
      message: prefix === "addr" ? FORM_ERROR.mainnetAddress : FORM_ERROR.invalidAddress,
    });
  });

export const createVaultSchema = z
  .object({
    agentKeyHash: z
      .string()
      .trim()
      .min(1, FORM_ERROR.required)
      .transform((value) => value.toLowerCase())
      .refine((value) => KEY_HASH.test(value), FORM_ERROR.invalidKeyHash),
    destinations: z
      .array(destinationField)
      .min(1, FORM_ERROR.noDestinations)
      .max(MAX_DESTINATIONS, FORM_ERROR.tooManyDestinations)
      .superRefine((list, ctx) => {
        const seen = new Set<string>();
        list.forEach((address, index) => {
          if (seen.has(address)) {
            ctx.addIssue({ code: "custom", message: FORM_ERROR.duplicateAddress, path: [index] });
          }
          seen.add(address);
        });
      }),
    maxSpend: amountField,
    periodUnit: z.enum(PERIOD_UNIT),
    maxFee: amountField,
    deposit: amountField,
  })
  .superRefine((values, ctx) => {
    // Cada pago se cobra con la comisión máxima: un tope menor no deja pagar nada.
    // El validador cobra payout + max_fee y exige payout > 0: con tope = comisión el agente no puede pagar nada.
    if (values.maxSpend <= values.maxFee) {
      ctx.addIssue({ code: "custom", message: FORM_ERROR.limitBelowFee, path: ["maxSpend"] });
    }
    if (values.deposit < MIN_DEPOSIT_ADA) {
      ctx.addIssue({ code: "custom", message: FORM_ERROR.depositTooLow, path: ["deposit"] });
    }
  });

export type CreateVaultValidation =
  | { ok: true; params: CreateVaultParams }
  | { ok: false; errors: FormErrors };

const FORM_ERROR_CODES = new Set<string>(Object.values(FORM_ERROR));
const isFormErrorCode = (value: string): value is FormErrorCode => FORM_ERROR_CODES.has(value);

export function validateCreateVault(values: CreateVaultFormValues): CreateVaultValidation {
  // Las filas vacías de la lista no cuentan: el usuario pudo agregar una y no llenarla.
  // Se guarda el índice original de cada fila para señalar el error en la fila correcta.
  const rows = values.destinations
    .map((address, index) => ({ address: address.trim(), index }))
    .filter((row) => row.address !== "");
  const destinations = rows.map((row) => row.address);
  const result = createVaultSchema.safeParse({ ...values, destinations });

  if (result.success) {
    const data = result.data;
    return {
      ok: true,
      params: {
        agentKeyHash: data.agentKeyHash,
        allowedDestinations: data.destinations,
        maxSpend: data.maxSpend,
        periodMs: periodToMs(data.periodUnit),
        maxFee: data.maxFee,
        deposit: data.deposit,
      },
    };
  }

  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    const [head, index] = issue.path;
    const field = (
      head === "destinations" && typeof index === "number"
        ? `destinations.${rows[index]?.index ?? index}`
        : issue.path.map(String).join(".")
    ) as FormField;
    // Se conserva el primer error de cada campo.
    if (errors[field] === undefined && isFormErrorCode(issue.message)) {
      errors[field] = issue.message;
    }
  }
  return { ok: false, errors };
}

export type AmountValidation = { ok: true; value: number } | { ok: false; error: FormErrorCode };

/** Valida un monto suelto (el del diálogo de depósito). */
export function validateAmount(input: string): AmountValidation {
  const result = amountField.safeParse(input);
  if (result.success) return { ok: true, value: result.data };
  const code = result.error.issues[0]?.message ?? FORM_ERROR.invalidAmount;
  return { ok: false, error: isFormErrorCode(code) ? code : FORM_ERROR.invalidAmount };
}
