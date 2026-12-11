// Chain queries for the AgentVault CLI: the UTxOs at an address and the tip.
//
// Two providers, picked from the environment:
//   - Koios, when KOIOS_URL is set (e.g. https://preprod.koios.rest/api/v1).
//     Works without a key; KOIOS_API_KEY (a Koios bearer token) is optional.
//   - Otherwise a Blockfrost-compatible API at MINIBF_URL: a local
//     `trix devnet` (default http://localhost:3164) or Blockfrost itself with
//     BLOCKFROST_PROJECT_ID.
// Both are mapped to the same shapes so the CLI does not care which one runs.

/** A UTxO, in Blockfrost's shape. */
export interface ApiUtxo {
    tx_hash: string;
    output_index: number;
    amount: Array<{ unit: string; quantity: string }>;
    inline_datum?: string | null;
}

export interface Chain {
    /** Which provider answers, for messages. */
    readonly name: string;
    utxosAt(address: string): Promise<ApiUtxo[]>;
    tipSlot(): Promise<number>;
}

/** Pages read per address before giving up (a guard against endless paging). */
export const MAX_PAGES = 50;

type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

export function chainFromEnv(env: Env = process.env, fetchImpl: Fetch = fetch): Chain {
    const koios = env.KOIOS_URL?.trim();
    if (koios) return koiosChain(koios.replace(/\/$/, ""), env.KOIOS_API_KEY, fetchImpl);
    const minibf = (env.MINIBF_URL?.trim() || "http://localhost:3164").replace(/\/$/, "");
    return blockfrostChain(minibf, env.BLOCKFROST_PROJECT_ID, fetchImpl);
}

function blockfrostChain(base: string, projectId: string | undefined, fetchImpl: Fetch): Chain {
    const headers: Record<string, string> = projectId ? { project_id: projectId } : {};
    async function get<T>(path: string): Promise<T | undefined> {
        const res = await fetchImpl(`${base}${path}`, { headers });
        if (res.status === 404) return undefined;
        if (!res.ok) throw new Error(`chain query ${path} failed: HTTP ${res.status}`);
        return (await res.json()) as T;
    }
    return {
        name: `Blockfrost-compatible API at ${base}`,
        async utxosAt(address) {
            // Blockfrost pages at 100; a vault address can hold more UTxOs.
            const all: ApiUtxo[] = [];
            for (let page = 1; ; page++) {
                const rows = (await get<ApiUtxo[]>(`/addresses/${address}/utxos?page=${page}`)) ?? [];
                // Past the cap, one extra page only tells "exactly full" from "more".
                if (page > MAX_PAGES) {
                    if (rows.length === 0) return all;
                    throw new Error(`${address} holds more than ${MAX_PAGES * 100} UTxOs`);
                }
                all.push(...rows);
                if (rows.length < 100) return all;
            }
        },
        async tipSlot() {
            const tip = await get<{ slot: number }>("/blocks/latest");
            if (!tip) throw new Error("could not read the chain tip");
            return tip.slot;
        },
    };
}

interface KoiosUtxo {
    tx_hash: string;
    tx_index: number;
    value: string;
    asset_list?: Array<{ policy_id: string; asset_name: string | null; quantity: string }> | null;
    inline_datum?: { bytes: string } | null;
}

function koiosChain(base: string, apiKey: string | undefined, fetchImpl: Fetch): Chain {
    const headers: Record<string, string> = { accept: "application/json" };
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;
    async function call<T>(path: string, body?: unknown): Promise<T> {
        const res = await fetchImpl(`${base}${path}`, {
            method: body ? "POST" : "GET",
            headers: body ? { ...headers, "content-type": "application/json" } : headers,
            body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok) throw new Error(`Koios ${path} failed: HTTP ${res.status}`);
        return (await res.json()) as T;
    }
    return {
        name: `Koios at ${base}`,
        async utxosAt(address) {
            // Koios returns at most 1000 rows per call; page with offset.
            const all: ApiUtxo[] = [];
            for (let page = 0; ; page++) {
                const rows = await call<KoiosUtxo[]>(`/address_utxos?offset=${page * 1000}&limit=1000`, {
                    _addresses: [address],
                    _extended: true,
                });
                // Past the cap, one extra page only tells "exactly full" from "more".
                if (page >= MAX_PAGES) {
                    if (rows.length === 0) return all;
                    throw new Error(`${address} holds more than ${MAX_PAGES * 1000} UTxOs`);
                }
                all.push(...rows.map(fromKoios));
                if (rows.length < 1000) return all;
            }
        },
        async tipSlot() {
            const [tip] = await call<Array<{ abs_slot: number }>>("/tip");
            if (!tip) throw new Error("could not read the chain tip");
            return tip.abs_slot;
        },
    };
}

export function fromKoios(u: KoiosUtxo): ApiUtxo {
    return {
        tx_hash: u.tx_hash,
        output_index: u.tx_index,
        amount: [
            { unit: "lovelace", quantity: String(u.value) },
            ...(u.asset_list ?? []).map((a) => ({
                unit: a.policy_id + (a.asset_name ?? ""),
                quantity: String(a.quantity),
            })),
        ],
        inline_datum: u.inline_datum?.bytes ?? null,
    };
}
