// Drives the AgentVault CLI (src/cli.ts) end to end on a throwaway Dolos
// devnet, the way a teammate would run it: create a vault, read its state, let
// the agent pay, then revoke.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { afterAll, beforeAll, expect, test } from "vitest";

import { TestDevnet } from "../devnet/utils";

const run = promisify(execFile);
const ADA = 1_000_000;

let devnet: TestDevnet;

beforeAll(async () => {
    devnet = await TestDevnet.start({
        wallets: { owner: [1_000 * ADA, 5 * ADA], agent: [5 * ADA], service: [2 * ADA] },
    });
}, 60_000);
afterAll(() => devnet?.stop());

async function cli(...args: string[]): Promise<string> {
    const owner = devnet.wallet("owner");
    const agent = devnet.wallet("agent");
    const { stdout } = await run("npx", ["tsx", "src/cli.ts", ...args], {
        env: {
            ...process.env,
            CARDANO_NETWORK: "local",
            TRP_URL: devnet.trpUrl,
            MINIBF_URL: devnet.minibfUrl,
            OWNER_ADDRESS: owner.address,
            OWNER_PRIVATE_KEY: owner.privateKeyHex,
            AGENT_ADDRESS: agent.address,
            AGENT_PRIVATE_KEY: agent.privateKeyHex,
        },
        timeout: 120_000,
    });
    return stdout;
}

test("create, state, pay and revoke through the CLI", async () => {
    const agent = devnet.wallet("agent");
    const service = devnet.wallet("service");

    const created = await cli("create", agent.keyHash, service.address, String(50 * ADA), String(100 * ADA));
    const token = /token:\s+([0-9a-f]{64})/.exec(created)?.[1];
    expect(token).toBeDefined();

    const before = JSON.parse(await cli("state", token!));
    expect(before.lovelace).toBe(String(100 * ADA));
    expect(before.agent).toBe(agent.keyHash);
    expect(before.spent).toBe(0);

    await cli("pay", token!, service.address, String(5 * ADA));
    const after = JSON.parse(await cli("state", token!));
    // Charged: payout + the default 2 ADA fee cap.
    expect(after.spent).toBe(7 * ADA);
    expect(after.periodEnd).toBeGreaterThan(0);

    await cli("revoke", token!);
    await expect(cli("state", token!)).rejects.toThrow(/no vault/);
}, 300_000);
