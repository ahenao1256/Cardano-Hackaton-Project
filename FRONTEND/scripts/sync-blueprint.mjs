// Copia del blueprint de Aiken (../blueprint/plutus.json) los dos campos que necesita la
// dApp: el hash del validador `agent_vault` (policy del NFT y dirección de las bóvedas) y su
// script compilado. Escribe src/lib/chain/vault-script.json, que va commiteado: así el build
// funciona aunque el blueprint no esté (p. ej. si el host solo ve la carpeta FRONTEND/).
//
// Corre solo en `predev` y `prebuild`. Si el blueprint falta, deja el archivo como está; si
// tampoco existe el archivo, escribe uno vacío y las acciones on-chain lanzan ChainError.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const blueprintPath = resolve(here, "..", "..", "blueprint", "plutus.json");
const outPath = resolve(here, "..", "src", "lib", "chain", "vault-script.json");

const EMPTY = { hash: null, compiledCode: null };

function write(data) {
  const text = `${JSON.stringify(data, null, 2)}\n`;
  const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : null;
  if (current !== text) writeFileSync(outPath, text);
}

if (!existsSync(blueprintPath)) {
  if (!existsSync(outPath)) write(EMPTY);
  console.warn(`[sync-blueprint] ${blueprintPath} no existe; se conserva vault-script.json.`);
  process.exit(0);
}

const blueprint = JSON.parse(readFileSync(blueprintPath, "utf8"));
const validator = (blueprint.validators ?? []).find((v) => String(v.title).endsWith("agent_vault.spend"));
if (!validator || typeof validator.hash !== "string" || typeof validator.compiledCode !== "string") {
  console.warn("[sync-blueprint] el blueprint no trae el validador agent_vault.spend; se conserva vault-script.json.");
  if (!existsSync(outPath)) write(EMPTY);
  process.exit(0);
}

write({ hash: validator.hash, compiledCode: validator.compiledCode });
console.log(`[sync-blueprint] agent_vault ${validator.hash}`);
