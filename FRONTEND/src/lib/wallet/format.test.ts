import { describe, expect, it } from "vitest";
import {
  classifyNetwork,
  lovelaceToAdaString,
  parseLovelace,
  shortenAddress,
} from "./format";

const ADDR =
  "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3jcu5d8ps7zex2k2xt3uqxgjqnnj83ws8lhrn648jjxtwq2y49ely";

describe("lovelaceToAdaString", () => {
  it("convierte lovelace exactos a tADA con dos decimales mínimos", () => {
    expect(lovelaceToAdaString(BigInt(0), "en")).toBe("0.00");
    expect(lovelaceToAdaString(BigInt(1_000_000), "en")).toBe("1.00");
    expect(lovelaceToAdaString(BigInt(1_500_000), "en")).toBe("1.50");
  });

  it("conserva hasta 6 decimales sin redondear (sin floats)", () => {
    expect(lovelaceToAdaString(BigInt(1), "en")).toBe("0.000001");
    expect(lovelaceToAdaString(BigInt(1_234_567), "en")).toBe("1.234567");
    expect(lovelaceToAdaString(BigInt(10_120_000), "en")).toBe("10.12");
  });

  it("agrupa los miles según el locale", () => {
    expect(lovelaceToAdaString(BigInt(1_234_567_000_000), "en")).toBe(
      "1,234,567.00",
    );
    expect(lovelaceToAdaString(BigInt(1_234_567_000_000), "es")).toBe(
      "1.234.567,00",
    );
    expect(lovelaceToAdaString(BigInt(2_500_000), "es")).toBe("2,50");
  });

  it("no pierde precisión con montos mayores que Number.MAX_SAFE_INTEGER", () => {
    const huge = BigInt("45000000000000000123456");
    expect(lovelaceToAdaString(huge, "en")).toBe(
      "45,000,000,000,000,000.123456",
    );
  });

  it("formatea montos negativos con el signo delante", () => {
    expect(lovelaceToAdaString(BigInt(-2_500_000), "en")).toBe("-2.50");
  });
});

describe("parseLovelace", () => {
  it("acepta solo enteros no negativos en texto", () => {
    expect(parseLovelace("0")).toBe(BigInt(0));
    expect(parseLovelace("9007199254740993")).toBe(
      BigInt("9007199254740993"),
    );
  });

  it("rechaza valores inválidos", () => {
    expect(parseLovelace("")).toBeNull();
    expect(parseLovelace("-1")).toBeNull();
    expect(parseLovelace("1.5")).toBeNull();
    expect(parseLovelace("abc")).toBeNull();
    expect(parseLovelace(undefined)).toBeNull();
  });
});

describe("shortenAddress", () => {
  it("deja el prefijo bech32, una elipsis y los últimos 6 caracteres", () => {
    expect(shortenAddress(ADDR)).toBe("addr_test1…y49ely");
  });

  it("funciona con addresses de mainnet", () => {
    expect(shortenAddress("addr1qxy8abcdefghjklmnpqrstuvwxyz023456")).toBe(
      "addr1…023456",
    );
  });

  it("no recorta addresses que ya son cortas", () => {
    expect(shortenAddress("addr_test1abcdef")).toBe("addr_test1abcdef");
  });
});

describe("classifyNetwork", () => {
  it("networkId 0 con address de testnet es testnet", () => {
    expect(classifyNetwork(0, ADDR)).toBe("testnet");
    expect(classifyNetwork(0, null)).toBe("testnet");
  });

  it("networkId 1 es mainnet", () => {
    expect(classifyNetwork(1, "addr1qxy8abc")).toBe("mainnet");
    expect(classifyNetwork(1, null)).toBe("mainnet");
  });

  it("sin datos, o con datos contradictorios, es desconocida", () => {
    expect(classifyNetwork(null, null)).toBe("unknown");
    expect(classifyNetwork(0, "addr1qxy8abc")).toBe("unknown");
    expect(classifyNetwork(1, ADDR)).toBe("unknown");
    expect(classifyNetwork(7, null)).toBe("unknown");
  });
});
