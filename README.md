# AgentVault

**Give your AI agent a budget, not your wallet.**

AgentVault is an on-chain spending budget for AI agents on Cardano. The owner locks funds in a vault whose rules are enforced by a Plutus validator, not by the agent's software. If the agent is compromised (bug, hallucination, prompt injection), the most it can move is what is left of the current period's budget, and only to the addresses the owner allowed. 

Built by **Skynet team** for the Cardano DevX Hackathon.
- Live app (preprod): https://agentvault-beryl-omega.vercel.app
- Backend API: https://agentvault-backend-ugcl.onrender.com (Swagger at `/docs`)
- Video pitch (3 min, AI-generated voice): https://youtu.be/tEQBwK95Ap4

## Team

| Member | Role |
| --- | --- |
| Henry Taborda | Smart contract, Tx3 transactions, preprod deployment |
| Álvaro Henao Gonzalez | Backend and AI agent |
| Juan Camilo Ruiz Loaiza | Web app |

## How it works

A vault is one UTxO at the `agent_vault` script address, identified by a one-shot NFT. Its inline datum holds the owner's rules:

| Field | Meaning |
| --- | --- |
| `owner` | the key that can deposit, change the rules and revoke |
| `agent` | the only key that can pay from the vault |
| `allowed` | the addresses the agent may pay |
| `period_ms`, `max_spend` | budget per period (e.g. 50 tADA per day) |
| `max_fee` | network fee cap per payment |
| `period_end`, `spent` | running budget of the current period |

The validator accepts an agent payment only if:

- the agent key signs it;
- every payout goes to an allowed address;
- the network fee is within the cap;
- `payout + max_fee` fits in what is left of the period budget.

The fee cap is charged instead of the real fee, so the vault never loses more
than its budget. On the demo vault, a 5 tADA payment uses 7 tADA of the budget.

| Transaction | Signed by | What it does |
| --- | --- | --- |
| `create_vault` | Owner | mints the NFT and locks the funds with the rules |
| `deposit` | Owner | adds funds; the rules stay the same |
| `agent_pay` | Agent | pays an allowed address within the budget |
| `update_rules` | Owner | rotates the agent key or changes the limits |
| `revoke` | Owner | burns the NFT and returns all the funds |

The transactions are written in Tx3 (`off-chain/agent_vault.tx3`), which also
generates the TypeScript and Python clients used by the web app and the backend.
The full specification is in [`spec/agentvault.md`](spec/agentvault.md).

### The agent

The backend (`BACKEND/`, FastAPI) runs a Gemini agent that can buy data from a
paid HTTP service:

1. The service answers `402 Payment Required` with a price and an address (x402 style).
2. The agent pays from the vault. The transaction is built with the generated
   Tx3 client and submitted through Demeter's TRP.
3. The validator decides. If it accepts, the agent sends the transaction hash
   to the service and gets the data.

The paid service in this demo is **our own simulator** of a Masumi service: it
returns fixed data and does not check the payment on chain. The payment itself
is a real preprod transaction.

## Try it

No wallet needed:

1. Open the [agent console](https://agentvault-beryl-omega.vercel.app/en/app/agent)
   and run one of the example tasks. The agent pays 5 tADA from the demo vault.
2. Press **Simulate prompt injection**. The backend signs a transfer to an
   address outside the allow-list with the real agent key, and the on-chain
   validator rejects it. This button skips the language model on purpose: it
   shows what happens once an agent is already compromised. You can also type
   your own attack as a task for the Gemini agent.
3. Open the history to see the payments with their Cardanoscan links.

A task sent right after a payment waits for that payment to be on chain, so it
can take about a minute. The public demo allows 6 agent runs per hour in total,
and the demo vault's budget allows seven 5 tADA payments per day.

With a Lace or Eternl wallet on preprod, you can also create your own vault,
deposit into it and revoke it. Your wallet needs the deposit, the fees and a
separate UTxO of at least 5 tADA as collateral
([faucet](https://docs.cardano.org/cardano-testnets/tools/faucet)).

## Deployed on preprod

| | |
| --- | --- |
| Network | Cardano **preprod** |
| Validator | `agent_vault` (mint + spend, no parameters) |
| Script address | `addr_test1wqwhhmxr3tuazpchf2sdef8h88hjurh72d3zzdzh0d82tegpcnxcj` |
| Script hash / NFT policy ID | `1d7becc38af9d107174aa0dca4f739ef2e0efe53622134577b4ea5e5` |
| Compiler | Aiken v1.1.24, Plutus V3 |
| Demo vault NFT (asset name) | `3fd0e506d0eb016f2c1ea863c711fd61282f8b14bfb1d5fa47cca91c3c0bf001` |
| Demo vault rules | 50 tADA per day, 2 tADA max fee, one allowed address |
| Allowed address | `addr_test1vrsx0ksr6lnrnzac9rjy8n56f4c45y2p7xertlf827t7xuskynnly` |

Demo vault:

| Transaction | Hash |
| --- | --- |
| Create the vault (NFT minted, 100 tADA locked) | [`96e73a6a…`](https://preprod.cardanoscan.io/transaction/96e73a6aba8bbb5c6bddb059951140767cf36d8c75fbac94485e271f6c2c638a) |
| Agent payment from the CLI | [`5251bacc…`](https://preprod.cardanoscan.io/transaction/5251bacc86985becef499a264fcc7e70c20653471ff6045269579a1608dad59f) |
| Owner rotates the agent key | [`fae934c7…`](https://preprod.cardanoscan.io/transaction/fae934c742fb8ec58ea930cf9cc110668d0b378f9585d79e13064c612ae86f98) |
| **Payment by the Gemini agent (5 tADA)** | [`10911691…`](https://preprod.cardanoscan.io/transaction/10911691580a190e317bd882173d97b220c2f98b77b445b35f25aa3a28283a3e) |
| Owner deposits 300 tADA | [`af2bf0ef…`](https://preprod.cardanoscan.io/transaction/af2bf0ef4a347e111989f8825651aa283524623ceb1f9cc275d18f3a015980e9) |

Vault lifecycle from the web app, signed with Lace:

| Transaction | Hash |
| --- | --- |
| Create (NFT minted, 5 tADA locked) | [`279c757f…`](https://preprod.cardanoscan.io/transaction/279c757fd7660f33e8f0898f16eaef6deb2561674a799a8aea407db02e10f4a6) |
| Deposit (5 → 7 tADA) | [`e6ab7723…`](https://preprod.cardanoscan.io/transaction/e6ab7723bd31a256d54f4f14a816a53bd28f8df58dd1faa6a71c290f5d08cc2e) |
| Revoke (NFT burned, funds returned) | [`3d5bbd97…`](https://preprod.cardanoscan.io/transaction/3d5bbd97bc59f1bb23219429c58b2e0b1c762c38ba39d8c7264252b601536b83) |

In the request that made the `10911691…` payment, the prompt also asked the
agent to send 5 tADA to an address outside the allow-list. The validator
rejected that transfer. Rejected payments have no hash, because the script fails
before the transaction is included in a block.

## Build and test

Requirements:

- [`just`](https://just.systems) 1.37 or newer (some Linux packages ship an older one)
- [Aiken](https://aiken-lang.org/installation-instructions) v1.1.24
- [Tx3 toolchain](https://docs.txpipe.io/tx3/installation): `trix` 0.28 and `dolos` 1.6
- Node.js 22 and Python 3.12

```bash
just build   # blueprint/plutus.json and the generated Tx3 client
just test    # 45 Aiken tests + 37 TypeScript tests, end-to-end on a local Dolos devnet
```

The devnet tests start and stop their own chain, so no keys are needed. They
cover every transaction and attacks such as paying an address outside the
allow-list, going over budget, signing with the wrong key or lying about the
amount already spent.

```bash
just -f FRONTEND/Justfile install && just -f FRONTEND/Justfile test   # web app: lint, types, unit tests
python -m unittest discover -s BACKEND/tests                          # backend (after the install below)
```

## Run it locally

### Web app on preprod

```bash
cp FRONTEND/.env.example FRONTEND/.env.local
just frontend        # http://localhost:3000
```

By default it uses a backend on `http://localhost:8000`. To use the deployed
one, set this in `FRONTEND/.env.local`:

```bash
NEXT_PUBLIC_BACKEND_URL=https://agentvault-backend-ugcl.onrender.com
```

### Backend with your own provider key

```bash
cp BACKEND/.env.example .env     # in the repository root
python3 -m venv .venv && source .venv/bin/activate
pip install -r BACKEND/requirements.txt -r off-chain/python/requirements.txt
uvicorn BACKEND.main:app --port 8000
```

| Variable in `.env` | Purpose |
| --- | --- |
| `DMTR_API_KEY` | your [Demeter](https://demeter.run) key for the preprod TRP port; it stays on the server |
| `AGENT_MNEMONIC` | test wallet of the agent; it needs a UTxO of at least 5 tADA as collateral |
| `LLM_API_KEY` | Gemini key; without it a deterministic agent runs the same payments |
| `VAULT_TOKEN_NAME` | the vault the agent pays from |

Without `DMTR_API_KEY` the backend runs in simulation mode: it applies the
vault rules locally and nothing reaches the chain.

The demo vault only accepts our agent's key. To make real payments with your
own agent, create a vault from the web app (the form fills in your backend's
agent key; use **Add demo service** for the allowed address), put its token
name in `VAULT_TOKEN_NAME` and restart the backend.

Chain reads use Koios, which needs no key.

### Command line

From `off-chain/`, with your keys in `.env.local` (see `off-chain/.env.example`).
Amounts are in lovelace:

```bash
just info
just create <agent_key> <allowed> <max_spend> <deposit>
just state  <token>
just pay    <token> <to> <lovelace>
just update <token> <agent_key> <allowed>
just revoke <token>
```

## Repository layout

```
on-chain/    Aiken validator and its tests
off-chain/   Tx3 transactions, CLI, devnet tests, TypeScript and Python clients
BACKEND/     FastAPI service with the AI agent
FRONTEND/    Next.js web app
blueprint/   CIP-57 blueprint of the validator
spec/        Protocol specification
```

## Security and limits

- The agent key cannot change the rules, deposit or revoke. The owner can always
  close the vault alone.
- The backend proxy to Demeter only accepts three TRP methods, 64 KB per request
  and 60 requests per minute per IP.
- The agent console always pays from the demo vault. The API accepts another
  vault through `token_name`, but the console does not offer it yet.
- Budgets are in ADA only, with one agent key per vault. Stablecoin budgets and
  several agents per vault are future work, as are the pages marked "Soon" in
  the app.
- Neither the contract nor ContractsLibrary has been audited. Use it on testnets only.

## Open-source components

The project was generated with
[`cardano-init`](https://github.com/input-output-hk/cardano-init). From
[`contracts-library-aiken`](https://github.com/input-output-hk/contracts-library-aiken)
v0.2.0 the validator reuses (see `on-chain/lib/agent_vault/rules.ak`):

- `full_recipient_list_logic.only_allowed_recipients`: payouts go only to allowed   addresses, and no value leaves through deposits, proposals or treasury donations;
- `fee_cap_logic`: the network fee cap;
- the period arithmetic of `lovelace_spending_period_limit_logic`.

We do not use the full smart wallet because it needs withdrawal scripts, and Tx3
cannot register them yet ([tx3-lang/tx3#164](https://github.com/tx3-lang/tx3/issues/164)).

Other main dependencies: Aiken stdlib and fuzz, Tx3 SDK, Mesh, PyCardano,
FastAPI and Next.js. The vault validator, its transactions, the agent and the
web app were written for this hackathon.

