// Unit tests for the browser pieces: the CIP-30 signer and the TRP proxy route.
// No network: the wallet and the upstream TRP are stubbed.

import { ed25519 } from "@noble/curves/ed25519";
import { blake2b } from "@noble/hashes/blake2b";
import { bech32 } from "bech32";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test, vi } from "vitest";

import { POST } from "./trp-route";
import { WalletSigner, vkeyWitnesses, walletParty, type Cip30Api } from "./wallet-signer";

const sk = new Uint8Array(32).fill(1);
const pk = ed25519.getPublicKey(sk);
const keyHash = Buffer.from(blake2b(pk, { dkLen: 28 }));
const addressBytes = Buffer.concat([Buffer.from([0x60]), keyHash]); // enterprise, testnet
const address = bech32.encode("addr_test", bech32.toWords(addressBytes), 1023);

function witnessSet(witnesses: Array<[Uint8Array, Uint8Array]>, tagged: boolean): string {
    const parts = [Buffer.from([0xa1, 0x00])];
    if (tagged) parts.push(Buffer.from([0xd9, 0x01, 0x02]));
    parts.push(Buffer.from([0x80 + witnesses.length]));
    for (const [k, s] of witnesses) {
        parts.push(Buffer.from([0x82, 0x58, 0x20]), Buffer.from(k), Buffer.from([0x58, 0x40]), Buffer.from(s));
    }
    return Buffer.concat(parts).toString("hex");
}

function wallet(ws: string): Cip30Api {
    return {
        getChangeAddress: async () => addressBytes.toString("hex"),
        getNetworkId: async () => 0,
        signTx: async () => ws,
    };
}

const sig = new Uint8Array(64).fill(9);
const other = ed25519.getPublicKey(new Uint8Array(32).fill(2));

test.each([false, true])("reads vkey witnesses with tag258=%s", (tagged) => {
    const [w] = vkeyWitnesses(witnessSet([[pk, sig]], tagged));
    expect(Buffer.from(w.key)).toEqual(Buffer.from(pk));
    expect(Buffer.from(w.sig)).toEqual(Buffer.from(sig));
});

test("keeps the witness of the signing address when the wallet returns several", async () => {
    const signer = new WalletSigner(wallet(witnessSet([[other, sig], [pk, sig]], true)), address);
    const w = await signer.sign({ txHashHex: "00", txCborHex: "00" });
    expect(w.key.content).toBe(Buffer.from(pk).toString("hex"));
    expect(w.type).toBe("vkey");
});

test("fails when the wallet signs with another key", async () => {
    const signer = new WalletSigner(wallet(witnessSet([[other, sig]], false)), address);
    await expect(signer.sign({ txHashHex: "00", txCborHex: "00" })).rejects.toThrow(/no signature for/);
});

test("a rejected signTx becomes a clear error", async () => {
    const api = { ...wallet(""), signTx: async () => Promise.reject(new Error("user declined")) };
    await expect(new WalletSigner(api, address).sign({ txHashHex: "00", txCborHex: "00" })).rejects.toThrow(/did not sign/);
});

test("walletParty turns the CIP-30 hex address into bech32", async () => {
    expect((await walletParty(wallet(""))).address).toBe(address);
});

test("reads indefinite-length witness lists, tagged or not", () => {
    const pair = (k: Uint8Array) => Buffer.concat([Buffer.from([0x82, 0x58, 0x20]), Buffer.from(k), Buffer.from([0x58, 0x40]), Buffer.from(sig)]);
    for (const tag of [[], [0xd9, 0x01, 0x02]]) {
        const ws = Buffer.concat([Buffer.from([0xa1, 0x00, ...tag, 0x9f]), pair(other), pair(pk), Buffer.from([0xff])]);
        expect(vkeyWitnesses(ws.toString("hex")).map((w) => Buffer.from(w.key).toString("hex"))).toEqual([
            Buffer.from(other).toString("hex"),
            Buffer.from(pk).toString("hex"),
        ]);
    }
});

test.each([
    ["testnet base", 0x00, "addr_test"],
    ["mainnet base", 0x01, "addr"],
    ["mainnet enterprise", 0x61, "addr"],
    ["testnet pointer", 0x40, "addr_test"],
])("walletParty accepts a %s address", async (_label, header, prefix) => {
    const raw = Buffer.concat([Buffer.from([header]), keyHash, Buffer.alloc(header >> 4 === 4 ? 3 : header >> 4 === 6 ? 0 : 28, 5)]);
    const api = { ...wallet(""), getChangeAddress: async () => raw.toString("hex") };
    const { address: got } = await walletParty(api);
    expect(bech32.decode(got, 1023).prefix).toBe(prefix);
});

test.each([
    ["script enterprise", 0x70],
    ["script base", 0x10],
    ["reward", 0xe0],
])("walletParty refuses a %s address before any signing prompt", async (_label, header) => {
    const signTx = vi.fn();
    const raw = Buffer.concat([Buffer.from([header]), keyHash]);
    const api = { getChangeAddress: async () => raw.toString("hex"), getNetworkId: async () => 0, signTx };
    await expect(walletParty(api)).rejects.toThrow(/not paid to a key/);
    expect(signTx).not.toHaveBeenCalled();
});

test("the signer does not use Node's Buffer (it runs in the browser)", () => {
    // Stubbing Buffer away at runtime is not a fair test: cborg decides at load
    // time whether to use it. So check the source instead.
    const code = readFileSync(fileURLToPath(new URL("./wallet-signer.ts", import.meta.url)), "utf8")
        .split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    expect(code).not.toMatch(/\bBuffer\b/);
});

// ---- TRP proxy route --------------------------------------------------------

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const rpc = (method: string) => new Request("http://x/api/trp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 7, method, params: {} }) });

test("the proxy forwards allowed methods and adds the key server-side", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    vi.stubEnv("TRP_API_KEY", "secret-key");
    const upstream = vi.fn(async () => new Response('{"jsonrpc":"2.0","id":7,"result":{}}', { status: 200 }));
    vi.stubGlobal("fetch", upstream);

    const res = await POST(rpc("trp.resolve"));
    expect(res.status).toBe(200);
    const [url, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://trp.example");
    expect((init.headers as Record<string, string>)["dmtr-api-key"]).toBe("secret-key");
    expect(await res.text()).not.toContain("secret-key");
});

test("the proxy refuses other methods, bad JSON and a missing TRP_URL", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);

    expect((await POST(rpc("trp.dumpLogs"))).status).toBe(403);
    expect((await POST(new Request("http://x/api/trp", { method: "POST", body: "nope" }))).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();

    vi.stubEnv("TRP_URL", "");
    expect((await POST(rpc("trp.resolve"))).status).toBe(500);
});

const post = (body: string, headers: Record<string, string> = {}) =>
    POST(new Request("http://x/api/trp", { method: "POST", body, headers }));

test("the proxy answers 400 (not a crash) to null, batches and primitives", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    for (const body of ["null", "[]", '[{"jsonrpc":"2.0","id":1,"method":"trp.resolve"}]', "42", '"trp.resolve"']) {
        expect((await post(body, { "x-forwarded-for": "10.0.0.2" })).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
});

test("the body limit counts bytes, not characters", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    vi.stubGlobal("fetch", vi.fn());
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "trp.resolve", params: { pad: "ñ".repeat(600_000) } });
    expect(body.length).toBeLessThan(1_000_000); // under the limit in UTF-16 units...
    expect(new TextEncoder().encode(body).byteLength).toBeGreaterThan(1_000_000); // ...over it in bytes
    expect((await post(body, { "x-forwarded-for": "10.0.0.3" })).status).toBe(413);
});

test("an oversized TRP response is not passed on", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x".repeat(2_000_001), { status: 200 })));
    const res = await POST(new Request("http://x/api/trp", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.4" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "trp.resolve", params: {} }),
    }));
    expect(res.status).toBe(502);
});

test("each client IP is limited to 60 calls a minute", async () => {
    vi.stubEnv("TRP_URL", "https://trp.example");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    const call = (ip: string) => post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "trp.checkStatus", params: {} }), { "x-forwarded-for": `${ip}, 10.9.9.9` });
    for (let i = 0; i < 60; i++) expect((await call("10.0.0.5")).status).toBe(200);
    expect((await call("10.0.0.5")).status).toBe(429);
    expect((await call("10.0.0.6")).status).toBe(200);
});
