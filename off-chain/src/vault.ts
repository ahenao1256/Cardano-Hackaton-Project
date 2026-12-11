// Bridge from the on-chain blueprint to the AgentVault Tx3 protocol.
//
// The `agent_vault` validator is not parameterized, so every vault shares one
// script: this module reads it from `../blueprint/plutus.json` and returns the
// values for the tx3 `env {}` block plus the vault address. It also holds the
// small helpers every caller needs: the vault NFT name for a seed UTxO, and a
// bech32 address in the Plutus `Address` shape the datum's allow-list uses.

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { bech32 } from "bech32";

/** Shape of the CIP-57 blueprint — only the fields this bridge reads. */
interface Blueprint {
    validators: Array<{ title: string; compiledCode: string; hash: string }>;
}

/** Values for the tx3 `env {}` block (index signature: the SDK's `ArgMap`). */
export interface VaultEnv {
    vault_policy: string;
    vault_script: string;
    [key: string]: string;
}

export interface VaultScript {
    env: VaultEnv;
    /** Script hash: vault address payment credential and NFT policy id. */
    hash: string;
    /** Bech32 enterprise script address every vault lives at. */
    address: string;
}

/** Plutus `Credential`, as the generated client encodes variants. */
export type PlutusCredential = { VerificationKey: { hash: string } } | { Script: { hash: string } };

/** Plutus `Address` (payment + optional inline stake credential). */
export interface PlutusAddress {
    payment_credential: PlutusCredential;
    stake_credential: { Some: { value: { Inline: { credential: PlutusCredential } } } } | { None: Record<string, never> };
}

export const BLUEPRINT_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "blueprint", "plutus.json");

/** Load `../blueprint/plutus.json`, or `undefined` when it hasn't been built yet. */
export function loadBlueprint(path = BLUEPRINT_PATH): Blueprint | undefined {
    if (!existsSync(path)) return undefined;
    return JSON.parse(readFileSync(path, "utf-8")) as Blueprint;
}

/** The `agent_vault` script for network id `networkId` (0 = testnet). */
export function vaultScript(blueprint: Blueprint, networkId = 0): VaultScript {
    const v = blueprint.validators.find((val) => val.title.endsWith("agent_vault.spend"));
    if (!v) {
        throw new Error(
            `blueprint has no "agent_vault.spend" validator (found: ${blueprint.validators
                .map((x) => x.title)
                .join(", ")}) — run \`just build\``,
        );
    }
    return {
        // Aiken's `compiledCode` is already the single-CBOR script tx3 wants.
        env: { vault_policy: v.hash, vault_script: v.compiledCode },
        hash: v.hash,
        address: scriptAddress(v.hash, networkId),
    };
}

/** Enterprise address (no stake part) of a script hash. */
export function scriptAddress(hash: string, networkId = 0): string {
    const bytes = Buffer.concat([Buffer.from([0x70 | networkId]), Buffer.from(hash, "hex")]);
    return bech32.encode(networkId === 1 ? "addr" : "addr_test", bech32.toWords(bytes), 1023);
}

/**
 * Asset name of the NFT of the vault created from seed `txHash#outputIndex`:
 * the first 31 bytes of the tx id followed by the index (one byte), as in
 * `vault_token_name` on-chain.
 */
export function vaultTokenName(txHash: string, outputIndex: number): string {
    if (outputIndex < 0 || outputIndex > 255) throw new Error(`seed index ${outputIndex} does not fit in one byte`);
    return txHash.slice(0, 62) + outputIndex.toString(16).padStart(2, "0");
}

/** Decode a Shelley bech32 address into the Plutus `Address` shape. */
export function toPlutusAddress(address: string): PlutusAddress {
    const { words } = bech32.decode(address, 1023);
    const bytes = Buffer.from(bech32.fromWords(words));
    const header = bytes[0] >> 4;
    const credential = (isScript: boolean, hash: Buffer): PlutusCredential =>
        isScript ? { Script: { hash: hash.toString("hex") } } : { VerificationKey: { hash: hash.toString("hex") } };
    const payment = credential((header & 0b0001) === 1, bytes.subarray(1, 29));
    if (header <= 0b0011) {
        // Base address: payment + stake credential.
        const stake = credential((header & 0b0010) === 2, bytes.subarray(29, 57));
        return {
            payment_credential: payment,
            stake_credential: { Some: { value: { Inline: { credential: stake } } } },
        };
    }
    if (header === 0b0110 || header === 0b0111) {
        // Enterprise address: no stake part.
        return { payment_credential: payment, stake_credential: { None: {} } };
    }
    throw new Error(`unsupported address type ${header} (only base and enterprise addresses)`);
}
