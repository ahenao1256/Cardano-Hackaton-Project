// Nombre del NFT de una bóveda: los primeros 31 bytes del tx id de la UTxO semilla seguidos
// del índice de salida en un byte, igual que `vault_token_name` on-chain y que
// `vaultTokenName` de off-chain/src/vault.ts.

const TX_ID = /^[0-9a-f]{64}$/;

export function vaultTokenName(txHash: string, outputIndex: number): string {
  const txId = txHash.toLowerCase();
  if (!TX_ID.test(txId)) throw new Error(`invalid transaction id "${txHash}"`);
  if (!Number.isInteger(outputIndex) || outputIndex < 0 || outputIndex > 255) {
    throw new Error(`seed index ${outputIndex} does not fit in one byte`);
  }
  return txId.slice(0, 62) + outputIndex.toString(16).padStart(2, "0");
}
