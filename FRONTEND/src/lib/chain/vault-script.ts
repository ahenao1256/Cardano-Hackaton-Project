// Script `agent_vault` para la dApp. Sale de vault-script.json, que scripts/sync-blueprint.mjs
// copia de blueprint/plutus.json (regla del repo: el blueprint es el contrato on-chain ->
// off-chain). Si no hay script, `getVaultScript()` devuelve null y las acciones lanzan ChainError.

import { scriptAddress } from "./address";
import vaultScriptJson from "./vault-script.json";

export interface VaultScript {
  /** Valores del bloque `env {}` del protocolo Tx3. */
  env: { vault_policy: string; vault_script: string };
  /** Hash del script: policy del NFT y credencial de pago de la dirección de las bóvedas. */
  hash: string;
  /** Dirección enterprise donde viven todas las bóvedas (testnet). */
  address: string;
}

type ScriptJson = { hash: string | null; compiledCode: string | null };

const HEX_28 = /^[0-9a-f]{56}$/;
const HEX = /^[0-9a-f]+$/;

/** Valida la forma de vault-script.json; null si falta o está vacío. */
export function parseVaultScript(json: ScriptJson, networkId = 0): VaultScript | null {
  const { hash, compiledCode } = json;
  if (hash === null || compiledCode === null) return null;
  if (!HEX_28.test(hash) || !HEX.test(compiledCode)) return null;
  return {
    env: { vault_policy: hash, vault_script: compiledCode },
    hash,
    address: scriptAddress(hash, networkId),
  };
}

const SCRIPT = parseVaultScript(vaultScriptJson as ScriptJson);

export function getVaultScript(): VaultScript | null {
  return SCRIPT;
}
