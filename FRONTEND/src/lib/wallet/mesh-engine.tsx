"use client";

// Motor de billetera sobre @meshsdk/react 2.0.0-beta.2. Solo corre en el navegador: el
// proveedor lo carga con next/dynamic y ssr: false (Mesh y sus dependencias tocan `window`).
//
// De Mesh se usan MeshProvider, useWallet (connect, disconnect, wallet, connected,
// connecting, error, name) y useWalletList. La address, la red y el saldo se leen
// directamente de la instancia (MeshCardanoBrowserWallet) porque en esta beta
// `useLovelace` consulta el saldo una sola vez y la `address` del contexto no se limpia al
// desconectar. La persistencia de Mesh (`mesh-wallet-persist`) no se usa: reconectar con
// ella llama a `enable()` y puede pedir permiso de nuevo; aquí se comprueba antes
// `isEnabled()` de CIP-30.

import {
  MeshCardanoBrowserWallet,
  MeshProvider,
  useWallet,
  useWalletList,
} from "@meshsdk/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearLastWallet,
  getCip30Entry,
  readLastWallet,
  saveLastWallet,
} from "./browser";
import { classifyConnectError } from "./errors";
import { parseLovelace } from "./format";
import {
  WALLET_STATUS,
  type InstalledWallet,
  type WalletEngineProps,
  type WalletErrorCode,
  type WalletSnapshot,
} from "./types";

interface WalletInfo {
  /** Instancia de la que salió la lectura: evita mostrar datos de una billetera anterior. */
  source: MeshCardanoBrowserWallet;
  address: string;
  networkId: number;
  lovelace: bigint | null;
}

interface PendingAttempt {
  walletId: string;
  silent: boolean;
}

function toInstalled(list: { id: string; name: string; icon: string }[]): InstalledWallet[] {
  return list.map(({ id, name, icon }) => ({ id, name, icon }));
}

async function readLovelace(wallet: MeshCardanoBrowserWallet): Promise<bigint | null> {
  const balance = await wallet.getBalanceMesh();
  const lovelace = balance.find((asset) => asset.unit === "lovelace");
  // Una billetera sin UTxO no trae la entrada "lovelace": su saldo es 0.
  return lovelace === undefined ? BigInt(0) : parseLovelace(lovelace.quantity);
}

async function readInfo(
  wallet: MeshCardanoBrowserWallet,
): Promise<Omit<WalletInfo, "source">> {
  const [networkId, changeAddress, lovelace] = await Promise.all([
    wallet.getNetworkId(),
    wallet.getChangeAddressBech32().catch(() => ""),
    readLovelace(wallet),
  ]);
  let address = changeAddress;
  if (address === "") {
    const used = await wallet.getUsedAddressesBech32();
    address = used[0] ?? "";
  }
  if (address === "") throw new Error("The wallet returned no address");
  return { address, networkId, lovelace };
}

function MeshBridge({ onSnapshot, onActions }: WalletEngineProps) {
  const {
    connect: meshConnect,
    disconnect: meshDisconnect,
    wallet,
    connected,
    connecting,
    error: meshError,
    name,
  } = useWallet();
  const meshList = useWalletList();

  const [refreshedList, setRefreshedList] = useState<InstalledWallet[] | null>(null);
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [error, setError] = useState<WalletErrorCode | null>(null);
  // Billetera que se está conectando, para mostrarla en el modal (el ref es para la lógica).
  const [pendingId, setPendingId] = useState<string | null>(null);
  const pending = useRef<PendingAttempt | null>(null);

  const wallets = useMemo(
    () => refreshedList ?? toInstalled(meshList),
    [refreshedList, meshList],
  );

  // Error de una conexión en curso: Mesh no lanza, lo deja en `error` del contexto.
  useEffect(() => {
    const attempt = pending.current;
    if (meshError === undefined || attempt === null) return;
    pending.current = null;
    if (attempt.silent) {
      clearLastWallet();
      return;
    }
    setError(classifyConnectError(meshError));
  }, [meshError]);

  // Con la billetera habilitada, se leen la address, la red y el saldo.
  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    const attempt = pending.current;
    readInfo(wallet)
      .then((next) => {
        if (cancelled) return;
        pending.current = null;
        setInfo({ ...next, source: wallet });
        if (name !== undefined) saveLastWallet(name);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        pending.current = null;
        meshDisconnect();
        if (attempt?.silent) {
          clearLastWallet();
          return;
        }
        setError(classifyConnectError(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [connected, wallet, name, meshDisconnect]);

  const connect = useCallback(
    async (walletId: string, silent = false) => {
      setError(null);
      setPendingId(walletId);
      pending.current = { walletId, silent };
      await meshConnect(walletId, false);
    },
    [meshConnect],
  );

  const disconnect = useCallback(() => {
    pending.current = null;
    setPendingId(null);
    meshDisconnect();
    clearLastWallet();
    setInfo(null);
    setError(null);
  }, [meshDisconnect]);

  const refreshWallets = useCallback(() => {
    setRefreshedList(toInstalled(MeshCardanoBrowserWallet.getInstalledWallets()));
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!connected) return;
    try {
      const lovelace = await readLovelace(wallet);
      setInfo((current) =>
        current === null || current.source !== wallet ? current : { ...current, lovelace },
      );
    } catch {
      // Si la lectura falla se conserva el último saldo conocido.
    }
  }, [connected, wallet]);

  // Reconexión silenciosa: solo si la extensión ya autorizó este sitio (CIP-30 isEnabled).
  useEffect(() => {
    const lastWallet = readLastWallet();
    if (lastWallet === null) return;
    const entry = getCip30Entry(lastWallet);
    if (entry === null) return;
    let cancelled = false;
    entry
      .isEnabled()
      .then((enabled) => {
        if (!cancelled && enabled) void connect(lastWallet, true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [connect]);

  useEffect(() => {
    onActions({
      connect: (walletId) => connect(walletId),
      disconnect,
      refreshWallets,
      refreshBalance,
    });
  }, [onActions, connect, disconnect, refreshWallets, refreshBalance]);

  const snapshot = useMemo<WalletSnapshot>(() => {
    const isConnected = connected && info !== null && info.source === wallet;
    // Habilitada pero aún leyendo address, red y saldo: sigue "conectando".
    const loadingInfo = connected && !isConnected;
    const status = isConnected
      ? WALLET_STATUS.connected
      : connecting || loadingInfo
        ? WALLET_STATUS.connecting
        : error !== null
          ? WALLET_STATUS.error
          : WALLET_STATUS.disconnected;
    return {
      ready: true,
      status,
      wallets,
      walletId: isConnected ? (name ?? null) : pendingId,
      address: isConnected ? info.address : null,
      networkId: isConnected ? info.networkId : null,
      lovelace: isConnected ? info.lovelace : null,
      error: status === WALLET_STATUS.error ? error : null,
    };
  }, [connected, connecting, wallet, info, error, wallets, name, pendingId]);

  useEffect(() => {
    onSnapshot(snapshot);
  }, [onSnapshot, snapshot]);

  return null;
}

export default function MeshWalletEngine(props: WalletEngineProps) {
  return (
    <MeshProvider>
      <MeshBridge {...props} />
    </MeshProvider>
  );
}
