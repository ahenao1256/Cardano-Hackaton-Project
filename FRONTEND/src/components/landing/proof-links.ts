import { PREPROD_EXPLORER_TX } from "@/lib/chain/types";

// Transacciones reales del protocolo en preprod, enlazadas desde la landing.
export const PROOF_TXS = [
  { key: "pay", hash: "3c8cd5bc0aad8e7e6777c58216ba1dbaa879d5f1ccb6ff6e7f4ea2466a6a63c4" },
  { key: "create", hash: "279c757fd7660f33e8f0898f16eaef6deb2561674a799a8aea407db02e10f4a6" },
  { key: "revoke", hash: "3d5bbd97bc59f1bb23219429c58b2e0b1c762c38ba39d8c7264252b601536b83" },
] as const;

export type ProofTxKey = (typeof PROOF_TXS)[number]["key"];

export function proofTxUrl(hash: string): string {
  return `${PREPROD_EXPLORER_TX}${hash}`;
}

export const REPO_URL = "https://github.com/ahenao1256/Cardano-Hackaton-Project";
