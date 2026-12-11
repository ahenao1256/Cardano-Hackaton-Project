"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { classifyNetwork } from "./format";
import {
  INITIAL_SNAPSHOT,
  type CardanoWallet,
  type WalletActions,
  type WalletSnapshot,
} from "./types";

// El motor (Mesh) se carga solo en el navegador. Los hijos sí se renderizan en el
// servidor: el estado inicial es "desconectado", igual que el primer render del cliente,
// así no hay errores de hidratación. Para cambiar de motor (plan B) basta con apuntar
// este import a otro archivo que cumpla WalletEngineProps.
const WalletEngine = dynamic(() => import("./mesh-engine"), { ssr: false });

const noopActions: WalletActions = {
  connect: async () => undefined,
  disconnect: () => undefined,
  refreshWallets: () => undefined,
  refreshBalance: async () => undefined,
};

const WalletContext = createContext<CardanoWallet | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<WalletSnapshot>(INITIAL_SNAPSHOT);
  const actionsRef = useRef<WalletActions>(noopActions);

  const handleActions = useCallback((actions: WalletActions) => {
    actionsRef.current = actions;
  }, []);

  // Acciones estables que delegan en las del motor cuando ya cargó.
  const connect = useCallback((id: string) => actionsRef.current.connect(id), []);
  const disconnect = useCallback(() => actionsRef.current.disconnect(), []);
  const refreshWallets = useCallback(() => actionsRef.current.refreshWallets(), []);
  const refreshBalance = useCallback(() => actionsRef.current.refreshBalance(), []);

  const value = useMemo<CardanoWallet>(
    () => ({
      ...snapshot,
      network: classifyNetwork(snapshot.networkId, snapshot.address),
      walletName:
        snapshot.wallets.find((w) => w.id === snapshot.walletId)?.name ??
        snapshot.walletId,
      connect,
      disconnect,
      refreshWallets,
      refreshBalance,
    }),
    [snapshot, connect, disconnect, refreshWallets, refreshBalance],
  );

  return (
    <WalletContext.Provider value={value}>
      <WalletEngine onSnapshot={setSnapshot} onActions={handleActions} />
      {children}
    </WalletContext.Provider>
  );
}

/** Única puerta de la UI a la billetera. */
export function useCardanoWallet(): CardanoWallet {
  const context = useContext(WalletContext);
  if (context === null) {
    throw new Error("useCardanoWallet must be used inside <WalletProvider>");
  }
  return context;
}
