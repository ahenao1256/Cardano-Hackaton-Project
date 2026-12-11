// Unit tests for the chain-query providers (no network: fetch is stubbed).

import { expect, test } from "vitest";

import { MAX_PAGES, chainFromEnv } from "./chain";

type Call = { url: string; init?: RequestInit };

function stub(responses: unknown[]): { fetch: typeof fetch; calls: Call[] } {
    const calls: Call[] = [];
    const queue = [...responses];
    const f = (async (url: string | URL, init?: RequestInit) => {
        calls.push({ url: String(url), init });
        return new Response(JSON.stringify(queue.shift()), { status: 200 });
    }) as typeof fetch;
    return { fetch: f, calls };
}

test("KOIOS_URL wins and Koios UTxOs map to the Blockfrost shape", async () => {
    const { fetch, calls } = stub([
        [
            {
                tx_hash: "aa",
                tx_index: 1,
                value: "93172051",
                asset_list: [{ policy_id: "1d7b", asset_name: "3fd0", quantity: "1" }],
                inline_datum: { bytes: "d8799f", value: {} },
            },
            { tx_hash: "bb", tx_index: 0, value: "5000000", asset_list: [], inline_datum: null },
        ],
    ]);
    const chain = chainFromEnv(
        { KOIOS_URL: "https://preprod.koios.rest/api/v1/", MINIBF_URL: "http://ignored", KOIOS_API_KEY: "k" },
        fetch,
    );
    const utxos = await chain.utxosAt("addr_test1xyz");

    expect(utxos).toEqual([
        {
            tx_hash: "aa",
            output_index: 1,
            amount: [
                { unit: "lovelace", quantity: "93172051" },
                { unit: "1d7b3fd0", quantity: "1" },
            ],
            inline_datum: "d8799f",
        },
        { tx_hash: "bb", output_index: 0, amount: [{ unit: "lovelace", quantity: "5000000" }], inline_datum: null },
    ]);
    expect(calls[0].url).toBe("https://preprod.koios.rest/api/v1/address_utxos?offset=0&limit=1000");
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ _addresses: ["addr_test1xyz"], _extended: true });
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBe("Bearer k");
});

test("Koios tip is the absolute slot", async () => {
    const { fetch, calls } = stub([[{ abs_slot: 141250271, block_no: 5513867 }]]);
    const chain = chainFromEnv({ KOIOS_URL: "https://preprod.koios.rest/api/v1" }, fetch);
    expect(await chain.tipSlot()).toBe(141250271);
    expect(calls[0].url).toBe("https://preprod.koios.rest/api/v1/tip");
});

test("without KOIOS_URL it queries the Blockfrost-compatible API with the project id", async () => {
    const { fetch, calls } = stub([[{ tx_hash: "cc", output_index: 2, amount: [], inline_datum: null }], { slot: 42 }]);
    const chain = chainFromEnv({ MINIBF_URL: "https://cardano-preprod.blockfrost.io/api/v0/", BLOCKFROST_PROJECT_ID: "p" }, fetch);

    expect(await chain.utxosAt("addr_test1xyz")).toHaveLength(1);
    expect(await chain.tipSlot()).toBe(42);
    expect(calls[0].url).toBe("https://cardano-preprod.blockfrost.io/api/v0/addresses/addr_test1xyz/utxos?page=1");
    expect((calls[0].init?.headers as Record<string, string>).project_id).toBe("p");
    expect(calls[1].url).toBe("https://cardano-preprod.blockfrost.io/api/v0/blocks/latest");
});

test("Blockfrost pages until a short page", async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({ tx_hash: "dd", output_index: i, amount: [] }));
    const { fetch, calls } = stub([full, [{ tx_hash: "ee", output_index: 0, amount: [] }]]);
    const chain = chainFromEnv({}, fetch);

    expect(await chain.utxosAt("addr_test1xyz")).toHaveLength(101);
    expect(calls.map((c) => c.url)).toEqual([
        "http://localhost:3164/addresses/addr_test1xyz/utxos?page=1",
        "http://localhost:3164/addresses/addr_test1xyz/utxos?page=2",
    ]);
});

test("exactly MAX_PAGES full pages is fine; one UTxO more is an error", async () => {
    const page = (n: number) => Array.from({ length: n }, (_, i) => ({ tx_hash: "ff", output_index: i, amount: [] }));
    const full = Array.from({ length: MAX_PAGES }, () => page(100));

    const exact = stub([...full, []]);
    expect(await chainFromEnv({}, exact.fetch).utxosAt("addr_test1xyz")).toHaveLength(MAX_PAGES * 100);
    expect(exact.calls).toHaveLength(MAX_PAGES + 1);

    const more = stub([...full, page(1)]);
    await expect(chainFromEnv({}, more.fetch).utxosAt("addr_test1xyz")).rejects.toThrow(/more than 5000/);
});

test("Koios: exactly MAX_PAGES full pages is fine; one UTxO more is an error", async () => {
    const page = (n: number) => Array.from({ length: n }, (_, i) => ({ tx_hash: "ff", tx_index: i, value: "1" }));
    const full = Array.from({ length: MAX_PAGES }, () => page(1000));
    const env = { KOIOS_URL: "https://preprod.koios.rest/api/v1" };

    const exact = stub([...full, []]);
    expect(await chainFromEnv(env, exact.fetch).utxosAt("addr_test1xyz")).toHaveLength(MAX_PAGES * 1000);
    expect(exact.calls.at(-1)?.url).toContain(`offset=${MAX_PAGES * 1000}&limit=1000`);

    const more = stub([...full, page(1)]);
    await expect(chainFromEnv(env, more.fetch).utxosAt("addr_test1xyz")).rejects.toThrow(/more than 50000/);
});
