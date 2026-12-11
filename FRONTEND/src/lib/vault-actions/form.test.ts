import { describe, expect, it } from "vitest";
import { CHAIN_ERROR, ChainError } from "../chain/types";
import { bech32Prefix } from "./bech32";
import { chainErrorCode, shortenTokenName } from "./chain-errors";
import {
  DEFAULT_MAX_FEE_ADA,
  DEMO_SERVICE_ADDRESS,
  FORM_ERROR,
  MAX_DESTINATIONS,
  PERIOD_UNIT,
  adaToLovelace,
  isTestnetAddress,
  parseAdaAmount,
  periodHours,
  periodToMs,
  periodUnitOf,
  validateAmount,
  validateCreateVault,
  type CreateVaultFormValues,
} from "./form";

// Codificador bech32 mínimo, solo para fabricar address de prueba con checksum válido.
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
function encodeBech32(hrp: string, data: number[]): string {
  const gens = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  const polymod = (values: number[]) => {
    let chk = 1;
    for (const v of values) {
      const top = chk >>> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ v;
      gens.forEach((g, i) => {
        if ((top >>> i) & 1) chk ^= g;
      });
    }
    return chk >>> 0;
  };
  const hrpExp = [...[...hrp].map((c) => c.charCodeAt(0) >>> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];
  const mod = polymod([...hrpExp, ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = Array.from({ length: 6 }, (_, i) => (mod >>> (5 * (5 - i))) & 31);
  return `${hrp}1${[...data, ...checksum].map((d) => CHARSET[d]).join("")}`;
}
const payload = (seed: number) => Array.from({ length: 46 }, (_, i) => (i * 7 + seed) % 32);
const testnetAddress = (seed: number) => encodeBech32("addr_test", payload(seed));
const MAINNET_ADDRESS = encodeBech32("addr", payload(3));
const KEY_HASH = "ab".repeat(28);

function values(overrides: Partial<CreateVaultFormValues> = {}): CreateVaultFormValues {
  return {
    agentKeyHash: KEY_HASH,
    destinations: [DEMO_SERVICE_ADDRESS],
    maxSpend: "20",
    periodUnit: PERIOD_UNIT.day,
    maxFee: String(DEFAULT_MAX_FEE_ADA),
    deposit: "50",
    ...overrides,
  };
}

describe("conversión de unidades", () => {
  it("convierte la duración del periodo a ms", () => {
    expect(periodToMs(PERIOD_UNIT.hour)).toBe(3_600_000);
    expect(periodToMs(PERIOD_UNIT.day)).toBe(86_400_000);
    expect(periodToMs(PERIOD_UNIT.week)).toBe(604_800_000);
  });

  it("reconoce la unidad de un periodo leído de la cadena", () => {
    expect(periodUnitOf(86_400_000)).toBe(PERIOD_UNIT.day);
    expect(periodUnitOf(3_600_000)).toBe(PERIOD_UNIT.hour);
    expect(periodUnitOf(2 * 86_400_000)).toBeNull();
    expect(periodHours(2 * 86_400_000)).toBe(48);
    expect(periodHours(5_400_000)).toBe(1.5);
  });

  it("lee montos con punto o coma y hasta 6 decimales", () => {
    expect(parseAdaAmount("20")).toBe(20);
    expect(parseAdaAmount(" 1.5 ")).toBe(1.5);
    expect(parseAdaAmount("1,25")).toBe(1.25);
    expect(parseAdaAmount("0.000001")).toBe(0.000001);
  });

  it("rechaza montos que no son números de tADA", () => {
    for (const input of ["", "abc", "-1", "1.2.3", "1e3", "0.0000001", "1 000"]) {
      expect(parseAdaAmount(input)).toBeNull();
    }
  });

  it("pasa tADA a lovelace sin error de coma flotante", () => {
    expect(adaToLovelace(1.1)).toBe(BigInt(1_100_000));
    expect(adaToLovelace(0.000001)).toBe(BigInt(1));
    expect(adaToLovelace(2)).toBe(BigInt(2_000_000));
  });
});

describe("address de testnet", () => {
  it("acepta la address del servicio demo y otras con checksum válido", () => {
    expect(isTestnetAddress(DEMO_SERVICE_ADDRESS)).toBe(true);
    expect(isTestnetAddress(testnetAddress(1))).toBe(true);
  });

  it("rechaza mainnet, checksums rotos y texto suelto", () => {
    expect(bech32Prefix(MAINNET_ADDRESS)).toBe("addr");
    expect(isTestnetAddress(MAINNET_ADDRESS)).toBe(false);
    const broken = `${DEMO_SERVICE_ADDRESS.slice(0, -1)}q`;
    expect(isTestnetAddress(broken)).toBe(false);
    expect(isTestnetAddress(DEMO_SERVICE_ADDRESS.toUpperCase())).toBe(false);
    expect(isTestnetAddress("addr_test1hola")).toBe(false);
  });
});

describe("validateCreateVault", () => {
  it("arma los parámetros de la transacción con un formulario válido", () => {
    const result = validateCreateVault(
      values({ destinations: [` ${DEMO_SERVICE_ADDRESS} `, ""], maxSpend: "20,5", agentKeyHash: KEY_HASH.toUpperCase() }),
    );
    expect(result).toEqual({
      ok: true,
      params: {
        agentKeyHash: KEY_HASH,
        allowedDestinations: [DEMO_SERVICE_ADDRESS],
        maxSpend: 20.5,
        periodMs: 86_400_000,
        maxFee: 2,
        deposit: 50,
      },
    });
  });

  it("exige un key hash de 28 bytes en hex", () => {
    const result = validateCreateVault(values({ agentKeyHash: "abc" }));
    expect(result).toEqual({ ok: false, errors: { agentKeyHash: FORM_ERROR.invalidKeyHash } });
    expect(validateCreateVault(values({ agentKeyHash: "" }))).toMatchObject({
      errors: { agentKeyHash: FORM_ERROR.required },
    });
  });

  it("exige al menos un destino y marca la fila con el error", () => {
    expect(validateCreateVault(values({ destinations: ["", "  "] }))).toMatchObject({
      errors: { destinations: FORM_ERROR.noDestinations },
    });
    expect(validateCreateVault(values({ destinations: ["", DEMO_SERVICE_ADDRESS, MAINNET_ADDRESS] }))).toEqual({
      ok: false,
      errors: { "destinations.2": FORM_ERROR.mainnetAddress },
    });
    expect(validateCreateVault(values({ destinations: ["hola"] }))).toMatchObject({
      errors: { "destinations.0": FORM_ERROR.invalidAddress },
    });
  });

  it("rechaza destinos repetidos y más del máximo", () => {
    expect(validateCreateVault(values({ destinations: [DEMO_SERVICE_ADDRESS, DEMO_SERVICE_ADDRESS] }))).toMatchObject({
      errors: { "destinations.1": FORM_ERROR.duplicateAddress },
    });
    const many = Array.from({ length: MAX_DESTINATIONS + 1 }, (_, i) => testnetAddress(i));
    expect(validateCreateVault(values({ destinations: many }))).toMatchObject({
      errors: { destinations: FORM_ERROR.tooManyDestinations },
    });
  });

  it("exige números positivos", () => {
    const result = validateCreateVault(values({ maxSpend: "0", maxFee: "abc", deposit: "-5" }));
    expect(result).toEqual({
      ok: false,
      errors: {
        maxSpend: FORM_ERROR.notPositive,
        maxFee: FORM_ERROR.invalidAmount,
        deposit: FORM_ERROR.invalidAmount,
      },
    });
  });

  it("exige que el tope cubra la comisión máxima", () => {
    expect(validateCreateVault(values({ maxSpend: "1.5", maxFee: "2" }))).toEqual({
      ok: false,
      errors: { maxSpend: FORM_ERROR.limitBelowFee },
    });
    expect(validateCreateVault(values({ maxSpend: "2", maxFee: "2" })).ok).toBe(false);
    expect(validateCreateVault(values({ maxSpend: "2.5", maxFee: "2" })).ok).toBe(true);
  });

  it("exige un depósito mínimo para la UTxO de la bóveda", () => {
    expect(validateCreateVault(values({ deposit: "1" }))).toEqual({
      ok: false,
      errors: { deposit: FORM_ERROR.depositTooLow },
    });
  });
});

describe("validateAmount", () => {
  it("valida el monto del depósito", () => {
    expect(validateAmount("10,5")).toEqual({ ok: true, value: 10.5 });
    expect(validateAmount("")).toEqual({ ok: false, error: FORM_ERROR.required });
    expect(validateAmount("0")).toEqual({ ok: false, error: FORM_ERROR.notPositive });
    expect(validateAmount("x")).toEqual({ ok: false, error: FORM_ERROR.invalidAmount });
  });
});

describe("errores de cadena", () => {
  it("traduce cualquier excepción a un código", () => {
    expect(chainErrorCode(new ChainError(CHAIN_ERROR.rejected))).toBe(CHAIN_ERROR.rejected);
    expect(chainErrorCode(new Error("boom"))).toBe(CHAIN_ERROR.unknown);
    expect(chainErrorCode("x")).toBe(CHAIN_ERROR.unknown);
  });

  it("abrevia el nombre del token", () => {
    expect(shortenTokenName("a".repeat(64))).toBe(`${"a".repeat(8)}…${"a".repeat(6)}`);
    expect(shortenTokenName("abcd")).toBe("abcd");
  });
});
