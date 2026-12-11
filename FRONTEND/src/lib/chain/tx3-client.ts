// Cliente Tx3 del protocolo agent_vault, armado a mano con la API que usa el cliente que
// genera `trix codegen` (Tx3ClientBuilder.fromParts + withTxParams + withPartyUnchecked).
// Solo trae las tres transacciones que firma el dueño: create_vault, deposit y revoke.
//
// El tipo de cada parámetro (ParamType) sale de off-chain/agent_vault.tx3. Con él, tx3-sdk
// codifica `allowed: List<PlutusAddress>` en la forma `struct` que espera el resolver.

import { PollConfig, Tx3ClientBuilder, tii, type Party, type Tx3Client } from "tx3-sdk";
import type { PlutusAddress } from "./address";
import { CREATE_VAULT_TIR, DEPOSIT_TIR, REVOKE_TIR } from "./tir";
import type { VaultScript } from "./vault-script";

const { ParamType } = tii;
type ParamType = ReturnType<typeof ParamType.bytes>;

const bytes = ParamType.bytes();
const int = ParamType.integer();

const credential = ParamType.variant([
  { tag: "VerificationKey", fields: ParamType.record([["hash", bytes]]) },
  { tag: "Script", fields: ParamType.record([["hash", bytes]]) },
]);

const stakeCredential = ParamType.variant([
  { tag: "Inline", fields: ParamType.record([["credential", credential]]) },
  {
    tag: "Pointer",
    fields: ParamType.record([
      ["slot_number", int],
      ["transaction_index", int],
      ["certificate_index", int],
    ]),
  },
]);

const optionalStake = ParamType.variant([
  { tag: "Some", fields: ParamType.record([["value", stakeCredential]]) },
  { tag: "None", fields: ParamType.record([]) },
]);

const plutusAddress = ParamType.record([
  ["payment_credential", credential],
  ["stake_credential", optionalStake],
]);

/** Tipos de los parámetros de cada transacción (los del entorno y partes van sin tipo). */
export const TX_PARAMS: Record<TxName, Map<string, ParamType>> = {
  create_vault: new Map<string, ParamType>([
    ["seed", ParamType.utxoRef()],
    ["seed_tx", bytes],
    ["seed_ix", int],
    ["token_name", bytes],
    ["owner_key", bytes],
    ["agent_key", bytes],
    ["allowed", ParamType.list(plutusAddress)],
    ["period_ms", int],
    ["max_spend", int],
    ["max_fee", int],
    ["deposit", int],
  ]),
  deposit: new Map<string, ParamType>([
    ["token_name", bytes],
    ["amount", int],
  ]),
  revoke: new Map<string, ParamType>([["token_name", bytes]]),
};

export const TX_NAME = {
  createVault: "create_vault",
  deposit: "deposit",
  revoke: "revoke",
} as const;
export type TxName = (typeof TX_NAME)[keyof typeof TX_NAME];

const TRANSACTIONS = {
  create_vault: CREATE_VAULT_TIR,
  deposit: DEPOSIT_TIR,
  revoke: REVOKE_TIR,
} as const;

const PROFILE = "preprod";

export type CreateVaultArgs = {
  seed: string;
  seed_tx: string;
  seed_ix: number;
  token_name: string;
  owner_key: string;
  agent_key: string;
  allowed: PlutusAddress[];
  period_ms: number;
  max_spend: number;
  max_fee: number;
  deposit: number;
};

/** Cliente con la bóveda (dirección del script) y el dueño (firmante) ya ligados. */
export function vaultClient(trpEndpoint: string, script: VaultScript, owner: Party): Tx3Client {
  const builder = Tx3ClientBuilder.fromParts(
    TRANSACTIONS,
    { [PROFILE]: { environment: { ...script.env }, parties: {} } },
    [],
  )
    .trp({ endpoint: trpEndpoint })
    .withProfile(PROFILE);
  for (const [name, params] of Object.entries(TX_PARAMS)) builder.withTxParams(name, params);
  return builder
    .build()
    .withPartyUnchecked("vault", { kind: "address", address: script.address })
    .withPartyUnchecked("owner", owner);
}

/**
 * Sondeo de confirmación vía TRP (`trp.checkStatus`). Los bloques de preprod llegan cada
 * ~20 s pero a veces tardan minutos; el CLI usa el mismo margen (60 x 5 s).
 */
export const CONFIRM_POLL = new PollConfig(60, 5_000);
