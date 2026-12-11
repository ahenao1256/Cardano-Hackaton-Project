import { describe, expect, it } from "vitest";
import { COLLATERAL_LOVELACE, adaToLovelace, explorerUrl, pickSeed, validateCreateParams } from "./actions";
import type { KoiosUtxo } from "./koios";
import { CHAIN_ERROR, ChainError } from "./types";

const utxo = (index: number, ada: number, withToken = false): KoiosUtxo => ({
  tx_hash: "ab".repeat(32),
  tx_index: index,
  value: String(ada * 1_000_000),
  asset_list: withToken ? [{ policy_id: "cd".repeat(28), asset_name: "00", quantity: "1" }] : [],
});

const codeOf = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof ChainError ? error.code : "not-a-chain-error";
  }
};

describe("pickSeed", () => {
  it("usa la UTxO más grande y deja otra de >= 5 tADA para colateral", () => {
    expect(pickSeed([utxo(0, 6), utxo(1, 100), utxo(2, 20)], 10_000_000).tx_index).toBe(1);
  });

  it("si la única UTxO de colateral es la más grande, siembra con la siguiente", () => {
    expect(pickSeed([utxo(0, 100), utxo(1, 50, true)], 10_000_000).tx_index).toBe(1);
  });

  it("sin UTxO aparte para colateral -> noCollateral", () => {
    expect(codeOf(() => pickSeed([utxo(0, 100)], 10_000_000))).toBe(CHAIN_ERROR.noCollateral);
    expect(codeOf(() => pickSeed([utxo(0, 100), utxo(1, COLLATERAL_LOVELACE / 1e6 - 1)], 10_000_000))).toBe(
      CHAIN_ERROR.noCollateral,
    );
  });

  it("sin una UTxO que cubra depósito + margen -> insufficientFunds", () => {
    expect(codeOf(() => pickSeed([utxo(0, 10), utxo(1, 10)], 10_000_000))).toBe(CHAIN_ERROR.insufficientFunds);
  });
});

describe("validateCreateParams", () => {
  const valid = {
    agentKeyHash: "33".repeat(28),
    allowedDestinations: ["addr_test1wqwhhmxr3tuazpchf2sdef8h88hjurh72d3zzdzh0d82tegpcnxcj"],
    maxSpend: 50,
    periodMs: 86_400_000,
    maxFee: 2,
    deposit: 20,
  };

  it("acepta parámetros válidos y codifica las direcciones", () => {
    expect(validateCreateParams(valid).allowed).toHaveLength(1);
  });

  it.each([
    { agentKeyHash: "xyz" },
    { allowedDestinations: [] },
    { allowedDestinations: ["not-an-address"] },
    { periodMs: 0 },
    { maxFee: 0 },
    { deposit: 0 },
  ])("rechaza %o", (patch) => {
    expect(codeOf(() => validateCreateParams({ ...valid, ...patch }))).toBe(CHAIN_ERROR.unknown);
  });
});

describe("montos y enlaces", () => {
  it("convierte tADA a lovelace sin errores de coma flotante", () => {
    expect(adaToLovelace(1.1, "x")).toBe(1_100_000);
    expect(adaToLovelace(0.000001, "x")).toBe(1);
    expect(codeOf(() => adaToLovelace(-1, "x"))).toBe(CHAIN_ERROR.unknown);
  });

  it("enlaza al explorador de preprod", () => {
    expect(explorerUrl("ab")).toBe("https://preprod.cardanoscan.io/transaction/ab");
  });
});
