"use client";

import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { NETWORK_KIND, WALLET_STATUS, useCardanoWallet } from "@/lib/wallet";

/** Aviso visible cuando la billetera conectada está en mainnet (CIP-30 networkId = 1). */
export function WalletNetworkBanner() {
  const t = useTranslations("Wallet");
  const { status, network } = useCardanoWallet();

  if (status !== WALLET_STATUS.connected || network !== NETWORK_KIND.mainnet) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex items-start gap-3 border-t border-warning/30 bg-warning/10 px-4 py-3 text-sm md:px-8"
    >
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      <p>
        <span className="font-medium text-warning">{t("wrongNetwork")}.</span>{" "}
        <span className="text-foreground">{t("wrongNetworkDetail")}</span>
      </p>
    </div>
  );
}
