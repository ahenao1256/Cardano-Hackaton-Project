// A Tx3 signer for a CIP-30 browser wallet (Lace, Eternl, ...).
//
// Copia de off-chain/web/wallet-signer.ts. Único cambio: `raw[0] ?? …` en dos líneas, porque
// el tsconfig del frontend usa noUncheckedIndexedAccess.
//
// For the dApp (FRONTEND/): copy this file there; it needs tx3-sdk, cborg,
// bech32 and @noble/hashes. Usage, with `api` from window.cardano[id].enable():
//
//   const { party, address } = await walletParty(api);
//   const client = new Client({ endpoint: "/api/trp" }, "preprod")   // see trp-route.ts
//       .withVault(Party.address(VAULT_ADDRESS))
//       .withOwner(party);
//   const tx = await (await (await client.revoke({ token_name }).env(env).resolve()).sign()).submit();
//
// Verified on preprod (create_vault, deposit, revoke) through trp-route.ts with
// a wallet that returns tag-258 witness sets.
//
// tx3-sdk ships `cip30Party` / `Cip30Signer`, but their witness-set decoder
// rejects CBOR tag 258 (the Conway "set" tag that current wallets put around
// the vkey witness list). This signer accepts both shapes and keeps the
// witness whose key hash matches the address that signs.
//
// Browser-safe: no Node `Buffer`; hex goes through @noble/hashes/utils.

import { Party, type Signer } from "tx3-sdk";
import { decode } from "cborg";
import { blake2b } from "@noble/hashes/blake2b";
import { bytesToHex as hex, hexToBytes } from "@noble/hashes/utils";
import { bech32 } from "bech32";

/** The slice of the CIP-30 API this signer needs. */
export interface Cip30Api {
    getChangeAddress(): Promise<string>;
    getNetworkId(): Promise<number>;
    signTx(txCborHex: string, partialSign: boolean): Promise<string>;
}

type SignRequest = { txHashHex: string; txCborHex: string };
type TxWitness = {
    key: { content: string; contentType: "hex" };
    signature: { content: string; contentType: "hex" };
    type: "vkey";
};

/** The vkey witnesses of a CIP-30 witness set, with or without tag 258. */
export function vkeyWitnesses(witnessSetHex: string): Array<{ key: Uint8Array; sig: Uint8Array }> {
    // Conway set tag: the inner array is what we need. cborg >= 4 hands the
    // tag decoder a `decode` callback; older versions hand it the inner value.
    const tags: Array<(v: unknown) => unknown> = [];
    tags[258] = (v) => (typeof v === "function" ? (v as () => unknown)() : v);
    const ws = decode(hexToBytes(witnessSetHex), { useMaps: true, tags }) as Map<number, unknown>;
    if (!(ws instanceof Map)) throw new Error("CIP-30: witness set is not a CBOR map");
    const list = ws.get(0);
    if (list === undefined) return [];
    if (!Array.isArray(list)) throw new Error("CIP-30: vkey witnesses are not a list");
    return list.map((w, i) => {
        if (!Array.isArray(w) || !(w[0] instanceof Uint8Array) || !(w[1] instanceof Uint8Array)) {
            throw new Error(`CIP-30: vkey witness ${i} is not a [key, signature] pair`);
        }
        return { key: w[0], sig: w[1] };
    });
}

/**
 * Payment key hash (hex) of a Shelley address paid to a key. Address header,
 * high nibble: 0, 2, 4, 6 = payment key (base, base, pointer, enterprise);
 * 1, 3, 5, 7 = payment script; 8+ = Byron / reward. Only a key can sign here.
 */
export function paymentKeyHash(raw: Uint8Array): string {
    const type = (raw[0] ?? 0xff) >> 4;
    if (raw.length < 29 || type > 7 || type % 2 === 1) {
        throw new Error("CIP-30: the wallet's change address is not paid to a key; use a regular wallet account");
    }
    return hex(raw.subarray(1, 29));
}

const addressBytes = (address: string) => new Uint8Array(bech32.fromWords(bech32.decode(address, 1023).words));

export class WalletSigner implements Signer {
    constructor(
        private readonly api: Cip30Api,
        private readonly addr: string,
    ) {
        this.keyHash = paymentKeyHash(addressBytes(addr));
    }

    private readonly keyHash: string;

    address(): string {
        return this.addr;
    }

    async sign(request: SignRequest): Promise<TxWitness> {
        let witnessSet: string;
        try {
            witnessSet = await this.api.signTx(request.txCborHex, true);
        } catch (cause) {
            throw new Error("CIP-30: the wallet did not sign (rejected or failed)", { cause });
        }
        const mine = vkeyWitnesses(witnessSet).find((w) => hex(blake2b(w.key, { dkLen: 28 })) === this.keyHash);
        if (!mine) throw new Error(`CIP-30: the wallet returned no signature for ${this.addr}`);
        return {
            key: { content: hex(mine.key), contentType: "hex" },
            signature: { content: hex(mine.sig), contentType: "hex" },
            type: "vkey",
        };
    }
}

/** A signing Tx3 party for the wallet's change address. */
export async function walletParty(api: Cip30Api): Promise<{ party: Party; address: string }> {
    const raw = hexToBytes(await api.getChangeAddress());
    paymentKeyHash(raw); // refuse script / Byron / reward addresses before any signing prompt
    const prefix = ((raw[0] ?? 0) & 0x0f) === 1 ? "addr" : "addr_test";
    const address = bech32.encode(prefix, bech32.toWords(raw), 1023);
    return { party: Party.signer(new WalletSigner(api, address)), address };
}
