// Acceso mínimo y validado a `window.cardano` (CIP-30) y a localStorage.
// Solo se llama desde efectos o manejadores del navegador, nunca durante el render en servidor.

const LAST_WALLET_KEY = "agentvault:last-wallet";

interface Cip30Entry {
  isEnabled: () => Promise<boolean>;
}

function getCardanoNamespace(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  const cardano: unknown = Reflect.get(window, "cardano");
  return typeof cardano === "object" && cardano !== null
    ? (cardano as Record<string, unknown>)
    : null;
}

/** Entrada CIP-30 de una billetera, solo si expone `isEnabled()`. */
export function getCip30Entry(walletId: string): Cip30Entry | null {
  const entry = getCardanoNamespace()?.[walletId];
  if (typeof entry !== "object" || entry === null) return null;
  const isEnabled: unknown = Reflect.get(entry, "isEnabled");
  if (typeof isEnabled !== "function") return null;
  return { isEnabled: () => Promise.resolve(isEnabled.call(entry)).then(Boolean) };
}

export function readLastWallet(): string | null {
  try {
    return window.localStorage.getItem(LAST_WALLET_KEY);
  } catch {
    return null;
  }
}

export function saveLastWallet(walletId: string): void {
  try {
    window.localStorage.setItem(LAST_WALLET_KEY, walletId);
  } catch {
    // Almacenamiento bloqueado (modo privado, políticas): se ignora.
  }
}

export function clearLastWallet(): void {
  try {
    window.localStorage.removeItem(LAST_WALLET_KEY);
  } catch {
    // Igual que arriba.
  }
}
