import { describe, expect, it } from "vitest";
import { toPlutusAddress } from "./address";
import { decodeVaultDatum } from "./datum";
import { parseVaultUtxo, fetchOwnedVaults, type FetchLike } from "./koios";
import demo from "./__fixtures__/demo-vault-utxo.json";

// Fixture: UTxO real de la bóveda demo en preprod (Koios /address_utxos, 11-dic-2026).
const POLICY = "1d7becc38af9d107174aa0dca4f739ef2e0efe53622134577b4ea5e5";
const OWNER = "952b410d4eb44d7b6f791a550336ef4da032b3dbb6e7f9808c47ef8a";
const AGENT = "33a0ede63133fd1fc0816fa2bd3d4021db3ccb54cb90c93e922e4d4f";

describe("decodeVaultDatum", () => {
  const datum = decodeVaultDatum(demo.inline_datum.bytes);

  it("lee los ocho campos del datum real", () => {
    expect(datum).toMatchObject({
      owner: OWNER,
      agent: AGENT,
      periodMs: 86_400_000,
      maxSpend: 50_000_000,
      maxFee: 2_000_000,
      periodEnd: 1_797_033_600_000,
      spent: 7_000_000,
    });
  });

  it("convierte la allow-list a bech32 de testnet y vuelve a la misma credencial", () => {
    expect(datum.allowed).toHaveLength(1);
    const [address] = datum.allowed;
    expect(address).toMatch(/^addr_test1v/); // enterprise, pagada a una llave
    expect(toPlutusAddress(address ?? "")).toEqual({
      payment_credential: { VerificationKey: { hash: "e067da03d7e6398bb828e443ce9a4d715a1141f1b235fd275797e372" } },
      stake_credential: { None: {} },
    });
  });

  it("rechaza un CBOR que no es un VaultDatum", () => {
    expect(() => decodeVaultDatum("d87980")).toThrow(/eight fields/);
    expect(() => decodeVaultDatum("01")).toThrow(/constructor/);
  });
});

describe("parseVaultUtxo / fetchOwnedVaults", () => {
  it("arma la bóveda en tADA con su referencia", () => {
    expect(parseVaultUtxo(demo, POLICY)).toEqual({
      tokenName: "3fd0e506d0eb016f2c1ea863c711fd61282f8b14bfb1d5fa47cca91c3c0bf001",
      balance: 77.860255,
      ownerKeyHash: OWNER,
      agentKeyHash: AGENT,
      allowedDestinations: [expect.stringMatching(/^addr_test1v/)],
      periodMs: 86_400_000,
      maxSpend: 50,
      maxFee: 2,
      periodEnd: 1_797_033_600_000,
      spent: 7,
      utxoRef: "3c8cd5bc0aad8e7e6777c58216ba1dbaa879d5f1ccb6ff6e7f4ea2466a6a63c4#1",
    });
  });

  it("ignora UTxO sin NFT de la policy o con datum basura", () => {
    expect(parseVaultUtxo({ ...demo, asset_list: [] }, POLICY)).toBeNull();
    expect(parseVaultUtxo(demo, "00".repeat(28))).toBeNull();
    expect(parseVaultUtxo({ ...demo, inline_datum: { bytes: "d87980" } }, POLICY)).toBeNull();
  });

  it("filtra por dueño y manda la consulta extendida a Koios", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify([demo, { ...demo, tx_index: 2, asset_list: [] }]));
    };
    const mine = await fetchOwnedVaults(demo.address, POLICY, OWNER, fetchImpl);
    const theirs = await fetchOwnedVaults(demo.address, POLICY, AGENT, fetchImpl);
    expect(mine.map((v) => v.utxoRef)).toEqual([`${demo.tx_hash}#1`]);
    expect(theirs).toEqual([]);
    expect(calls[0]).toEqual({
      url: "/api/koios/address_utxos",
      body: { _addresses: [demo.address], _extended: true },
    });
  });
});
