import { FinalizedTimeoutError, trp } from "tx3-sdk";
import { describe, expect, it } from "vitest";
import { classifyChainError, toChainError } from "./errors";
import { KoiosError } from "./koios";
import { CHAIN_ERROR, ChainError } from "./types";

const notResolved = (collateral: boolean) =>
  new trp.InputNotResolvedError({
    name: collateral ? "collateral" : "funding",
    query: { collateral, minAmount: {}, refs: [], supportMany: false },
    search_space: { matched: [] },
  });

describe("classifyChainError", () => {
  it.each([
    ["firma rechazada (mensaje del firmador)", new Error("CIP-30: the wallet did not sign (rejected or failed)"), CHAIN_ERROR.rejected],
    ["CIP-30 TxSignError UserDeclined", new Error("CIP-30: x", { cause: { code: 2, info: "user declined" } }), CHAIN_ERROR.rejected],
    ["CIP-30 APIError Refused", { code: -3, info: "refused" }, CHAIN_ERROR.rejected],
    ["sin colateral (TRP)", notResolved(true), CHAIN_ERROR.noCollateral],
    ["fondos insuficientes (TRP)", notResolved(false), CHAIN_ERROR.insufficientFunds],
    ["fallo de script (TRP)", new trp.TxScriptFailureError({ logs: ["vault rejected"] }), CHAIN_ERROR.scriptFailure],
    ["proxy TRP caído", new trp.HttpError(502, "Bad Gateway"), CHAIN_ERROR.network],
    ["sin red", new trp.NetworkError("Failed to fetch"), CHAIN_ERROR.network],
    ["confirmación agotada", new FinalizedTimeoutError("ab", 60, 5000), CHAIN_ERROR.network],
    ["Koios", new KoiosError("Koios /address_utxos answered 503"), CHAIN_ERROR.network],
    ["texto de colateral", new Error("collateral input is too small"), CHAIN_ERROR.noCollateral],
    ["texto de script que dice rejected", new Error("script evaluation rejected the tx"), CHAIN_ERROR.scriptFailure],
    ["algo desconocido", new Error("boom"), CHAIN_ERROR.unknown],
  ])("%s", (_label, error, code) => {
    expect(classifyChainError(error)).toBe(code);
  });

  it("un ChainError conserva su código y su instancia", () => {
    const original = new ChainError(CHAIN_ERROR.noWallet);
    expect(toChainError(original)).toBe(original);
  });

  it("toChainError envuelve con mensaje y causa", () => {
    const cause = new trp.HttpError(503, "Service Unavailable");
    const wrapped = toChainError(cause);
    expect(wrapped).toBeInstanceOf(ChainError);
    expect(wrapped.code).toBe(CHAIN_ERROR.network);
    expect(wrapped.cause).toBe(cause);
  });
});
