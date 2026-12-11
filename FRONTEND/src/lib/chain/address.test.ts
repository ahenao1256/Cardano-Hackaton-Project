import { bech32 } from "bech32";
import { tii } from "tx3-sdk";
import { describe, expect, it } from "vitest";
import { fromPlutusAddress, paymentKeyHashOf, scriptAddress, toPlutusAddress } from "./address";
import { TX_PARAMS } from "./tx3-client";
import { getVaultScript, parseVaultScript } from "./vault-script";

const KEY = "11".repeat(28);
const STAKE = "22".repeat(28);
const SCRIPT = "33".repeat(28);

function encode(header: number, ...hashes: string[]): string {
  const bytes = Uint8Array.from([header, ...hashes.flatMap((h) => (h.match(/../g) ?? []).map((b) => parseInt(b, 16)))]);
  return bech32.encode("addr_test", bech32.toWords(bytes), 1023);
}

describe("direcciones allowed", () => {
  it("base con llave de pago y de stake -> Some(Inline(VerificationKey))", () => {
    expect(toPlutusAddress(encode(0x00, KEY, STAKE))).toEqual({
      payment_credential: { VerificationKey: { hash: KEY } },
      stake_credential: { Some: { value: { Inline: { credential: { VerificationKey: { hash: STAKE } } } } } },
    });
  });

  it("enterprise de llave o de script -> None", () => {
    expect(toPlutusAddress(encode(0x60, KEY))).toEqual({
      payment_credential: { VerificationKey: { hash: KEY } },
      stake_credential: { None: {} },
    });
    expect(toPlutusAddress(encode(0x70, SCRIPT)).payment_credential).toEqual({ Script: { hash: SCRIPT } });
  });

  it("ida y vuelta bech32 <-> Plutus para base, enterprise y stake de script", () => {
    for (const address of [encode(0x00, KEY, STAKE), encode(0x20, KEY, SCRIPT), encode(0x60, KEY), encode(0x70, SCRIPT)]) {
      expect(fromPlutusAddress(toPlutusAddress(address))).toBe(address);
    }
  });

  it("rechaza direcciones de recompensa", () => {
    expect(() => toPlutusAddress(encode(0xe0, STAKE))).toThrow(/unsupported/);
  });

  it("key hash de pago solo para direcciones pagadas a una llave", () => {
    expect(paymentKeyHashOf(encode(0x00, KEY, STAKE))).toBe(KEY);
    expect(() => paymentKeyHashOf(encode(0x70, SCRIPT))).toThrow(/not paid to a key/);
  });

  it("tx3-sdk codifica allowed como struct Plutus (Address = Constr 0, None = Constr 1)", () => {
    const allowed = TX_PARAMS.create_vault.get("allowed");
    if (!allowed) throw new Error("missing allowed param");
    expect(tii.encode(allowed, [toPlutusAddress(encode(0x60, KEY)), toPlutusAddress(encode(0x00, KEY, STAKE))])).toEqual({
      list: [
        {
          struct: {
            constructor: 0,
            fields: [
              { struct: { constructor: 0, fields: [{ bytes: KEY }] } },
              { struct: { constructor: 1, fields: [] } },
            ],
          },
        },
        {
          struct: {
            constructor: 0,
            fields: [
              { struct: { constructor: 0, fields: [{ bytes: KEY }] } },
              {
                struct: {
                  constructor: 0,
                  fields: [{ struct: { constructor: 0, fields: [{ struct: { constructor: 0, fields: [{ bytes: STAKE }] } }] } }],
                },
              },
            ],
          },
        },
      ],
    });
  });
});

describe("script agent_vault", () => {
  it("la dirección del blueprint es la de las bóvedas en preprod", () => {
    const script = getVaultScript();
    expect(script?.hash).toBe("1d7becc38af9d107174aa0dca4f739ef2e0efe53622134577b4ea5e5");
    expect(script?.address).toBe("addr_test1wqwhhmxr3tuazpchf2sdef8h88hjurh72d3zzdzh0d82tegpcnxcj");
    expect(scriptAddress(script?.hash ?? "")).toBe(script?.address);
  });

  it("sin blueprint (o con uno inválido) no hay script y la capa degrada", () => {
    expect(parseVaultScript({ hash: null, compiledCode: null })).toBeNull();
    expect(parseVaultScript({ hash: "zz", compiledCode: "00" })).toBeNull();
  });
});
