"use client";

import {
  AlertCircle,
  ChevronRight,
  ExternalLink,
  Loader2,
  RotateCcw,
  WalletMinimal,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { WALLET_STATUS, useCardanoWallet, type InstalledWallet } from "@/lib/wallet";
import { cn } from "@/lib/utils";

const INSTALL_LINKS = [
  { key: "installLace", href: "https://www.lace.io" },
  { key: "installEternl", href: "https://eternl.io" },
] as const;

const spinnerClass = "size-5 animate-spin motion-reduce:animate-none";

interface ConnectWalletDialogProps {
  /** Botón que abre el modal; al cerrarse, Radix le devuelve el foco. */
  trigger: React.ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnectStart: () => void;
}

export function ConnectWalletDialog({
  trigger,
  open,
  onOpenChange,
  onConnectStart,
}: ConnectWalletDialogProps) {
  const t = useTranslations("Wallet");
  const wallet = useCardanoWallet();
  // Tras un error, "Elegir otra billetera" vuelve a la lista sin borrar el error del motor.
  const [showListAfterError, setShowListAfterError] = useState(false);

  const handleOpenChange = (next: boolean) => {
    // Al abrir se vuelve a leer window.cardano: hay extensiones que se inyectan tarde.
    if (next) {
      wallet.refreshWallets();
      setShowListAfterError(false);
    }
    onOpenChange(next);
  };

  const startConnect = (walletId: string) => {
    setShowListAfterError(false);
    onConnectStart();
    void wallet.connect(walletId);
  };

  const pendingWallet = wallet.wallets.find((w) => w.id === wallet.walletId);
  const pendingName = pendingWallet?.name ?? wallet.walletName ?? "";

  let body: React.ReactNode;
  if (!wallet.ready) {
    body = (
      <StatusPanel>
        <Loader2 aria-hidden="true" className={cn(spinnerClass, "text-primary-soft")} />
        <p>{t("loadingWallets")}</p>
      </StatusPanel>
    );
  } else if (wallet.status === WALLET_STATUS.connecting) {
    body = (
      <StatusPanel>
        <div className="relative">
          <WalletIcon wallet={pendingWallet} size="lg" />
          <span className="absolute -right-2 -bottom-2 rounded-full bg-popover p-0.5">
            <Loader2 aria-hidden="true" className={cn(spinnerClass, "text-primary-soft")} />
          </span>
        </div>
        <p className="font-medium text-foreground">
          {t("connectingTo", { wallet: pendingName })}
        </p>
        <p className="text-muted-foreground">{t("approveInWallet")}</p>
      </StatusPanel>
    );
  } else if (wallet.status === WALLET_STATUS.error && !showListAfterError) {
    const walletId = wallet.walletId;
    body = (
      <div className="flex flex-col gap-4">
        <div
          role="alert"
          className="flex gap-3 rounded-lg border border-destructive-soft/40 bg-destructive/10 p-3"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive-soft" />
          <div className="flex flex-col gap-1">
            <p className="font-medium text-foreground">{t("errorTitle")}</p>
            <p className="text-muted-foreground">
              {t(`errors.${wallet.error ?? "unknown"}`)}
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          {walletId !== null && (
            <Button className="sm:flex-1" onClick={() => startConnect(walletId)}>
              <RotateCcw aria-hidden="true" />
              {t("retry")}
            </Button>
          )}
          <Button
            variant="outline"
            className="border-border sm:flex-1 dark:border-border"
            onClick={() => setShowListAfterError(true)}
          >
            {t("chooseAnother")}
          </Button>
        </div>
      </div>
    );
  } else if (wallet.wallets.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl border border-border bg-card">
          <WalletMinimal aria-hidden="true" className="size-6 text-primary-soft" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-medium text-foreground">{t("emptyTitle")}</p>
          <p className="text-muted-foreground">{t("emptyDescription")}</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          {INSTALL_LINKS.map((link) => (
            <Button
              key={link.key}
              variant="outline"
              className="border-border sm:flex-1 dark:border-border"
              asChild
            >
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                {t(link.key)}
                <ExternalLink aria-hidden="true" />
                <span className="sr-only">{t("opensInNewTab")}</span>
              </a>
            </Button>
          ))}
        </div>
      </div>
    );
  } else {
    body = (
      <ul aria-label={t("installedWallets")} className="flex flex-col gap-2">
        {wallet.wallets.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => startConnect(item.id)}
              aria-label={t("connectTo", { wallet: item.name })}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left transition-colors duration-200 ease-(--ease-out-expo) hover:border-primary-soft/50 hover:bg-input focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover focus-visible:outline-none"
            >
              <WalletIcon wallet={item} />
              <span className="flex-1 font-medium text-foreground">{item.name}</span>
              <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent closeLabel={t("close")} className="gap-5 p-6 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">{t("dialogTitle")}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        {/* Región viva: anuncia el cambio entre lista, conectando, error y vacío. */}
        <div aria-live="polite">{body}</div>
      </DialogContent>
    </Dialog>
  );
}

function StatusPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
      {children}
    </div>
  );
}

function WalletIcon({
  wallet,
  size = "md",
}: {
  wallet: InstalledWallet | undefined;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "size-12" : "size-8";
  if (wallet === undefined || wallet.icon === "") {
    return (
      <span className={cn("flex items-center justify-center rounded-lg bg-input", box)}>
        <WalletMinimal aria-hidden="true" className="size-1/2 text-primary-soft" />
      </span>
    );
  }
  return (
    // El ícono es un data URI que publica la propia extensión; next/image no aporta nada.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={wallet.icon} alt="" className={cn("rounded-lg object-contain", box)} />
  );
}
