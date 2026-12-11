import { describe, expect, it } from "vitest";
import { PREPROD_EXPLORER_TX } from "../chain/types";
import { displayDestination, latestLogs, shortenHash, txExplorerUrl } from "./display";
import { PAYMENT_STATUS, type AgentLog } from "./types";

describe("displayDestination", () => {
  it("abrevia una address bech32", () => {
    expect(displayDestination("addr_test1vptsmmz0kgunxrf257d75y7ryft8kz7k5hwzx260axfeynqc50pvn")).toBe(
      "addr_test1…c50pvn",
    );
  });

  it("deja intacto un destino que no es una address", () => {
    expect(displayDestination("external-untrusted-destination")).toBe("external-untrusted-destination");
  });
});

describe("shortenHash", () => {
  it("muestra 8 caracteres al inicio y 6 al final", () => {
    expect(shortenHash("0123456789abcdef".repeat(4))).toBe("01234567…abcdef");
  });

  it("no abrevia un hash corto", () => {
    expect(shortenHash("abc")).toBe("abc");
  });
});

describe("latestLogs", () => {
  const log = (id: string): AgentLog => ({
    id,
    step: "Pay",
    status: PAYMENT_STATUS.approved,
    amount: 5,
    destination: "addr_test1",
    txHash: null,
    validatorMessage: "",
    timestamp: "2026-12-10T15:04:05+00:00",
    simulated: true,
  });

  it("toma los primeros 5 (el origen ya entrega el más reciente primero)", () => {
    const logs = ["a", "b", "c", "d", "e", "f"].map(log);
    expect(latestLogs(logs).map((l) => l.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("txExplorerUrl", () => {
  const REAL_HASH = "9f2c1e7d0a4b3c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5";

  it("enlaza un hash real a Cardanoscan preprod", () => {
    expect(txExplorerUrl({ txHash: REAL_HASH, simulated: false })).toBe(
      `https://preprod.cardanoscan.io/transaction/${REAL_HASH}`,
    );
    expect(PREPROD_EXPLORER_TX).toBe("https://preprod.cardanoscan.io/transaction/");
  });

  it("no enlaza un hash simulado", () => {
    expect(txExplorerUrl({ txHash: REAL_HASH, simulated: true })).toBeNull();
  });

  it("no enlaza cuando no hay hash", () => {
    expect(txExplorerUrl({ txHash: null, simulated: false })).toBeNull();
  });
});
