// Direcciones Shelley <-> forma Plutus `Address` del datum de la bóveda.
// Adaptado de off-chain/src/vault.ts (toPlutusAddress, scriptAddress) sin `Buffer` de Node,
// para que corra en el navegador. La dirección inversa (datum -> bech32) replica
// `_decode_allowed_address` de BACKEND/models/vault_client.py.

import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { bech32 } from "bech32";

const BECH32_LIMIT = 1023;
const HASH_BYTES = 28;

/** Plutus `Credential` con la codificación de variantes del cliente Tx3. */
export type PlutusCredential = { VerificationKey: { hash: string } } | { Script: { hash: string } };

export type PlutusStakeCredential =
  | { Inline: { credential: PlutusCredential } }
  | { Pointer: { slot_number: number; transaction_index: number; certificate_index: number } };

/** Plutus `Address` (parte de pago + credencial de stake opcional). */
export interface PlutusAddress {
  payment_credential: PlutusCredential;
  stake_credential: { Some: { value: PlutusStakeCredential } } | { None: Record<string, never> };
}

export function addressBytes(address: string): Uint8Array {
  return new Uint8Array(bech32.fromWords(bech32.decode(address, BECH32_LIMIT).words));
}

function encodeAddress(bytes: Uint8Array): string {
  const networkId = (bytes[0] ?? 0) & 0x0f;
  return bech32.encode(networkId === 1 ? "addr" : "addr_test", bech32.toWords(bytes), BECH32_LIMIT);
}

/** Dirección enterprise (sin parte de stake) de un script. */
export function scriptAddress(scriptHash: string, networkId = 0): string {
  const bytes = new Uint8Array(1 + HASH_BYTES);
  bytes[0] = 0x70 | networkId;
  bytes.set(hexToBytes(scriptHash), 1);
  return encodeAddress(bytes);
}

/** Key hash de pago (hex) de una dirección bech32; lanza si la paga un script. */
export function paymentKeyHashOf(address: string): string {
  const raw = addressBytes(address);
  const type = (raw[0] ?? 0xff) >> 4;
  if (raw.length < 1 + HASH_BYTES || type > 7 || type % 2 === 1) {
    throw new Error(`${address} is not paid to a key`);
  }
  return bytesToHex(raw.subarray(1, 1 + HASH_BYTES));
}

function credential(isScript: boolean, hash: Uint8Array): PlutusCredential {
  const hex = bytesToHex(hash);
  return isScript ? { Script: { hash: hex } } : { VerificationKey: { hash: hex } };
}

/** Bech32 -> Plutus `Address` (solo direcciones base y enterprise, como el CLI). */
export function toPlutusAddress(address: string): PlutusAddress {
  const bytes = addressBytes(address);
  const header = (bytes[0] ?? 0xff) >> 4;
  if (bytes.length < 1 + HASH_BYTES) throw new Error(`${address} is too short`);
  const payment = credential((header & 0b0001) === 1, bytes.subarray(1, 1 + HASH_BYTES));
  if (header <= 0b0011) {
    if (bytes.length !== 1 + 2 * HASH_BYTES) throw new Error(`${address} is not a valid base address`);
    const stake = credential((header & 0b0010) === 2, bytes.subarray(1 + HASH_BYTES));
    return {
      payment_credential: payment,
      stake_credential: { Some: { value: { Inline: { credential: stake } } } },
    };
  }
  if (header === 0b0110 || header === 0b0111) {
    return { payment_credential: payment, stake_credential: { None: {} } };
  }
  throw new Error(`unsupported address type ${header} (only base and enterprise addresses)`);
}

function isScript(c: PlutusCredential): boolean {
  return "Script" in c;
}

function credentialHash(c: PlutusCredential): string {
  return "Script" in c ? c.Script.hash : c.VerificationKey.hash;
}

/** Entero natural en base 128 (formato de los punteros de dirección). */
function varUint(n: number): number[] {
  const out = [n & 0x7f];
  let rest = Math.floor(n / 128);
  while (rest > 0) {
    out.unshift((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128);
  }
  return out;
}

/** Plutus `Address` -> bech32 en la red `networkId` (0 = testnet). */
export function fromPlutusAddress(address: PlutusAddress, networkId = 0): string {
  const payment = address.payment_credential;
  const paymentBit = isScript(payment) ? 1 : 0;
  const parts: number[] = [];
  let header: number;
  if ("None" in address.stake_credential) {
    header = 0b0110 | paymentBit;
  } else {
    const stake = address.stake_credential.Some.value;
    if ("Inline" in stake) {
      header = (isScript(stake.Inline.credential) ? 0b0010 : 0) | paymentBit;
      parts.push(...hexToBytes(credentialHash(stake.Inline.credential)));
    } else {
      header = 0b0100 | paymentBit;
      parts.push(
        ...varUint(stake.Pointer.slot_number),
        ...varUint(stake.Pointer.transaction_index),
        ...varUint(stake.Pointer.certificate_index),
      );
    }
  }
  const bytes = Uint8Array.from([(header << 4) | networkId, ...hexToBytes(credentialHash(payment)), ...parts]);
  return encodeAddress(bytes);
}
