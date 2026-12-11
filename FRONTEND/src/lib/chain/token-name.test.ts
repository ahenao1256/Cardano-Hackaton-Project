import { describe, expect, it } from "vitest";
import { vaultTokenName } from "./token-name";

describe("vaultTokenName", () => {
  it("toma los primeros 31 bytes del tx id y el índice en un byte", () => {
    const tx = "3fd0e506d0eb016f2c1ea863c711fd61282f8b14bfb1d5fa47cca91c3c0bf0ff";
    // Una semilla con esos 31 bytes y salida 1 da el NFT de la bóveda demo en preprod.
    expect(vaultTokenName(tx, 1)).toBe("3fd0e506d0eb016f2c1ea863c711fd61282f8b14bfb1d5fa47cca91c3c0bf001");
    expect(vaultTokenName(tx.toUpperCase(), 255)).toMatch(/ff$/);
    expect(vaultTokenName(tx, 1)).toHaveLength(64);
  });

  it("rechaza índices que no caben en un byte y tx ids inválidos", () => {
    expect(() => vaultTokenName("ab".repeat(32), 256)).toThrow(/one byte/);
    expect(() => vaultTokenName("ab".repeat(32), -1)).toThrow(/one byte/);
    expect(() => vaultTokenName("xyz", 0)).toThrow(/invalid transaction id/);
  });
});
