import type { NetworkKind } from "./types";

// 1 ADA = 1.000.000 lovelace. Se usa BigInt(...) porque el target de TS es ES2017
// y no admite literales `n`.
const LOVELACE_PER_ADA = BigInt(1_000_000);
const ZERO = BigInt(0);
const MIN_FRACTION_DIGITS = 2;
const ADDRESS_TAIL = 6;

/**
 * Convierte lovelace a una cadena en ADA según el locale, sin pasar por floats:
 * la parte entera la formatea Intl (que acepta bigint) y la fracción se arma a mano.
 * Muestra entre 2 y 6 decimales, sin redondear.
 */
export function lovelaceToAdaString(lovelace: bigint, locale: string): string {
  const negative = lovelace < ZERO;
  const abs = negative ? -lovelace : lovelace;
  const whole = abs / LOVELACE_PER_ADA;
  const fraction = abs % LOVELACE_PER_ADA;

  const integerPart = new Intl.NumberFormat(locale).format(whole);
  const fractionPart = fraction
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(MIN_FRACTION_DIGITS, "0");

  return `${negative ? "-" : ""}${integerPart}${decimalSeparator(locale)}${fractionPart}`;
}

function decimalSeparator(locale: string): string {
  // El número 1.5 solo sirve para descubrir el separador del locale; no es un monto.
  const part = new Intl.NumberFormat(locale)
    .formatToParts(1.5)
    .find((p) => p.type === "decimal");
  return part?.value ?? ".";
}

/** Convierte una cantidad en texto (como la entrega Mesh) a bigint; null si no es válida. */
export function parseLovelace(quantity: string | undefined): bigint | null {
  if (quantity === undefined || !/^\d+$/.test(quantity)) return null;
  return BigInt(quantity);
}

/**
 * Abrevia una address bech32: prefijo humano (hasta el separador "1") + "…" + últimos 6.
 * El alfabeto bech32 no incluye "1", así que el último "1" es siempre el separador.
 */
export function shortenAddress(address: string): string {
  const separator = address.lastIndexOf("1");
  const prefix = separator >= 0 ? address.slice(0, separator + 1) : "";
  if (address.length <= prefix.length + ADDRESS_TAIL * 2) return address;
  return `${prefix}…${address.slice(-ADDRESS_TAIL)}`;
}

/**
 * Clasifica la red a partir de CIP-30 getNetworkId() (0 = cualquier testnet, 1 = mainnet)
 * y, si la hay, de la address. CIP-30 no distingue preprod de preview.
 */
export function classifyNetwork(
  networkId: number | null,
  address: string | null,
): NetworkKind {
  const addressKind =
    address === null
      ? null
      : address.startsWith("addr_test")
        ? "testnet"
        : address.startsWith("addr")
          ? "mainnet"
          : null;

  const idKind = networkId === 0 ? "testnet" : networkId === 1 ? "mainnet" : null;
  if (idKind === null) return "unknown";
  if (addressKind !== null && addressKind !== idKind) return "unknown";
  return idKind;
}
