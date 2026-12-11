// Decodificación del datum inline `VaultDatum` (CBOR de Plutus Data) sin depender de Mesh.
// Disposición (spec/agentvault.md, off-chain/agent_vault.tx3):
//   VaultDatum = Constr 0 [owner, agent, allowed: List<Address>, period_ms, max_spend,
//                          max_fee, period_end, spent]
//   Address    = Constr 0 [Credential, Option<Referenced<Credential>>]
// Referencia en Python: `_constructor`, `_decode_allowed_address` y `_fetch_onchain_state`
// de BACKEND/models/vault_client.py.

import { decode } from "cborg";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { fromPlutusAddress, type PlutusAddress, type PlutusCredential, type PlutusStakeCredential } from "./address";

/** Constructor de Plutus Data ya normalizado (índice + campos). */
export class Constr {
  constructor(
    readonly index: number,
    readonly fields: readonly unknown[],
  ) {}
}

type TagDecoder = (inner: () => unknown) => unknown;

function constrDecoder(index: number): TagDecoder {
  return (inner) => {
    const fields = inner();
    if (!Array.isArray(fields)) throw new Error("Plutus constructor fields are not a list");
    return new Constr(index, fields);
  };
}

/** Tags de constructor de Plutus: 121-127 (0-6), 1280-1400 (7-127) y 102 (forma general). */
function plutusTags(): Record<number, TagDecoder> {
  const tags: Record<number, TagDecoder> = {};
  for (let i = 0; i <= 6; i++) tags[121 + i] = constrDecoder(i);
  for (let i = 7; i <= 127; i++) tags[1280 + i - 7] = constrDecoder(i);
  tags[102] = (inner) => {
    const value = inner();
    if (!Array.isArray(value) || value.length !== 2 || !Array.isArray(value[1])) {
      throw new Error("Invalid general Plutus constructor");
    }
    return new Constr(Number(value[0]), value[1]);
  };
  // Enteros grandes (bignum positivo y negativo).
  tags[2] = (inner) => bytesToBigInt(asBytes(inner()));
  tags[3] = (inner) => BigInt(-1) - bytesToBigInt(asBytes(inner()));
  return tags;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let n = BigInt(0);
  for (const b of bytes) n = n * BigInt(256) + BigInt(b);
  return n;
}

function asBytes(value: unknown): Uint8Array {
  if (!(value instanceof Uint8Array)) throw new Error("Expected a Plutus bytestring");
  return value;
}

function asConstr(value: unknown, what: string): Constr {
  if (!(value instanceof Constr)) throw new Error(`Expected a Plutus constructor for ${what}`);
  return value;
}

/** Entero de Plutus a number; lanza si no cabe sin perder precisión. */
function asInt(value: unknown, what: string): number {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "bigint") {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw new Error(`${what} does not fit in a safe integer`);
    return n;
  }
  throw new Error(`Expected an integer for ${what}`);
}

export function decodePlutusData(cborHex: string): unknown {
  return decode(hexToBytes(cborHex), { useMaps: true, tags: plutusTags() });
}

function decodeCredential(value: unknown): PlutusCredential {
  const c = asConstr(value, "credential");
  const [hash] = c.fields;
  if (c.fields.length !== 1) throw new Error("Invalid Plutus credential");
  const hex = bytesToHex(asBytes(hash));
  if (c.index === 0) return { VerificationKey: { hash: hex } };
  if (c.index === 1) return { Script: { hash: hex } };
  throw new Error(`Unsupported Plutus credential constructor: ${c.index}`);
}

function decodeStake(value: unknown): PlutusAddress["stake_credential"] {
  const option = asConstr(value, "stake option");
  if (option.index === 1 && option.fields.length === 0) return { None: {} };
  if (option.index !== 0 || option.fields.length !== 1) throw new Error("Invalid Plutus Option stake credential");
  const stake = asConstr(option.fields[0], "stake credential");
  let referenced: PlutusStakeCredential;
  if (stake.index === 0 && stake.fields.length === 1) {
    referenced = { Inline: { credential: decodeCredential(stake.fields[0]) } };
  } else if (stake.index === 1 && stake.fields.length === 3) {
    referenced = {
      Pointer: {
        slot_number: asInt(stake.fields[0], "pointer slot"),
        transaction_index: asInt(stake.fields[1], "pointer tx index"),
        certificate_index: asInt(stake.fields[2], "pointer cert index"),
      },
    };
  } else {
    throw new Error("Unsupported Plutus stake credential");
  }
  return { Some: { value: referenced } };
}

/** Plutus `Address` del datum -> forma tipada. */
export function decodePlutusAddress(value: unknown): PlutusAddress {
  const address = asConstr(value, "address");
  if (address.index !== 0 || address.fields.length !== 2) throw new Error("Invalid Plutus Address datum");
  return {
    payment_credential: decodeCredential(address.fields[0]),
    stake_credential: decodeStake(address.fields[1]),
  };
}

/** `VaultDatum` decodificado. Montos en lovelace. */
export interface VaultDatum {
  owner: string;
  agent: string;
  /** Direcciones bech32 permitidas. */
  allowed: string[];
  periodMs: number;
  maxSpend: number;
  maxFee: number;
  periodEnd: number;
  spent: number;
}

/** Decodifica el CBOR (hex) de un `VaultDatum`; lanza si no tiene la forma esperada. */
export function decodeVaultDatum(cborHex: string, networkId = 0): VaultDatum {
  const datum = asConstr(decodePlutusData(cborHex), "VaultDatum");
  if (datum.index !== 0 || datum.fields.length !== 8) {
    throw new Error("VaultDatum must be constructor 0 with exactly eight fields");
  }
  const [owner, agent, allowed, periodMs, maxSpend, maxFee, periodEnd, spent] = datum.fields;
  if (!Array.isArray(allowed)) throw new Error("VaultDatum.allowed is not a list");
  return {
    owner: bytesToHex(asBytes(owner)),
    agent: bytesToHex(asBytes(agent)),
    allowed: allowed.map((a) => fromPlutusAddress(decodePlutusAddress(a), networkId)),
    periodMs: asInt(periodMs, "period_ms"),
    maxSpend: asInt(maxSpend, "max_spend"),
    maxFee: asInt(maxFee, "max_fee"),
    periodEnd: asInt(periodEnd, "period_end"),
    spent: asInt(spent, "spent"),
  };
}
