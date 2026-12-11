"use client";

import {
  AlertTriangle,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  LogOut,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  NETWORK_KIND,
  WALLET_STATUS,
  lovelaceToAdaString,
  shortenAddress,
  useCardanoWallet,
  type NetworkKind,
} from "@/lib/wallet";
import { ConnectWalletDialog } from "./connect-wallet-dialog";

const EXPLORER_ADDRESS_URL = "https://preprod.cardanoscan.io/address/";

export function WalletButton() {
  const t = useTranslations("Wallet");
  const locale = useLocale();
  const wallet = useCardanoWallet();
  const [dialogOpen, setDialogOpen] = useState(false);
  // Solo se avisa con toast de las conexiones que pidió el usuario, no de la reconexión silenciosa.
  const userConnect = useRef(false);

  useEffect(() => {
    if (!userConnect.current) return;
    if (wallet.status === WALLET_STATUS.connected) {
      userConnect.current = false;
      toast.success(t("toastConnected", { wallet: wallet.walletName ?? "" }));
    } else if (wallet.status === WALLET_STATUS.error) {
      userConnect.current = false;
    }
  }, [wallet.status, wallet.walletName, t]);

  const isConnected = wallet.status === WALLET_STATUS.connected && wallet.address !== null;

  if (!isConnected || wallet.address === null) {
    const connecting = wallet.status === WALLET_STATUS.connecting && !dialogOpen;
    return (
      <ConnectWalletDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnectStart={() => {
          userConnect.current = true;
        }}
        trigger={
          <Button variant="outline" aria-label={t("connect")}>
            {connecting ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Wallet aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {connecting ? t("connecting") : t("connect")}
            </span>
          </Button>
        }
      />
    );
  }

  const address = wallet.address;
  const short = shortenAddress(address);
  const wrongNetwork = wallet.network === NETWORK_KIND.mainnet;
  const balance =
    !wrongNetwork && wallet.lovelace !== null
      ? lovelaceToAdaString(wallet.lovelace, locale)
      : null;

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address);
      toast.success(t("toastCopied"));
    } catch {
      toast.error(t("toastCopyFailed"));
    }
  };

  const disconnect = () => {
    setDialogOpen(false);
    wallet.disconnect();
    toast(t("toastDisconnected"));
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) void wallet.refreshBalance();
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className="px-3 sm:px-4"
          aria-label={t("menuLabel", { address: short })}
        >
          {wrongNetwork ? (
            <AlertTriangle aria-hidden="true" className="text-warning" />
          ) : (
            <Wallet aria-hidden="true" className="text-primary-soft" />
          )}
          {/* En móvil solo queda el ícono: la address está en el aria-label y en el menú. */}
          <span className="hidden font-mono text-xs sm:inline">{short}</span>
          {wrongNetwork ? (
            <span className="hidden text-warning md:inline">{t("wrongNetworkShort")}</span>
          ) : (
            balance !== null && (
              <span className="hidden border-l border-border pl-2 font-mono text-xs tabular-nums md:inline">
                {balance} {t("unit")}
              </span>
            )
          )}
          <ChevronDown aria-hidden="true" className="hidden text-muted-foreground sm:block" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex flex-col gap-1 px-2 py-2 font-normal">
          <span className="text-xs text-muted-foreground">
            {t("connectedWith", { wallet: wallet.walletName ?? "" })}
          </span>
          <span className="font-mono text-sm text-foreground">{short}</span>
          <span className="mt-1 text-xs text-muted-foreground">{t("balance")}</span>
          <span className="font-mono text-sm text-foreground tabular-nums">
            {balance !== null ? `${balance} ${t("unit")}` : t("balanceUnavailable")}
          </span>
        </DropdownMenuLabel>

        <NetworkNote network={wallet.network} />

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void copyAddress()}>
          <Copy aria-hidden="true" />
          {t("copyAddress")}
        </DropdownMenuItem>
        {/* El enlace solo tiene sentido en testnet: la address de mainnet no existe en preprod. */}
        {wallet.networkId === 0 && (
          <DropdownMenuItem asChild>
            <a
              href={`${EXPLORER_ADDRESS_URL}${address}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink aria-hidden="true" />
              {t("viewOnExplorer")}
              <span className="sr-only">{t("opensInNewTab")}</span>
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={disconnect}>
          <LogOut aria-hidden="true" />
          {t("disconnect")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NetworkNote({ network }: { network: NetworkKind }) {
  const t = useTranslations("Wallet");
  if (network === NETWORK_KIND.mainnet) {
    return (
      <p className="flex gap-2 px-2 pb-2 text-xs text-warning">
        <AlertTriangle aria-hidden="true" className="mt-px size-3.5 shrink-0" />
        {t("wrongNetwork")}
      </p>
    );
  }
  return (
    <p className="flex gap-2 px-2 pb-2 text-xs text-muted-foreground">
      <Info aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      {network === NETWORK_KIND.testnet ? t("testnetNote") : t("unknownNetwork")}
    </p>
  );
}
