"use client";

import { Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConnectWalletDialog } from "@/components/wallet/connect-wallet-dialog";

/** Botón "Conectar wallet" para los estados vacíos; reutiliza el diálogo de la topbar. */
export function ConnectWalletCta() {
  const t = useTranslations("vaultActions.owned");
  const [open, setOpen] = useState(false);
  return (
    <ConnectWalletDialog
      open={open}
      onOpenChange={setOpen}
      onConnectStart={() => undefined}
      trigger={
        <Button type="button">
          <Wallet aria-hidden="true" />
          {t("connect")}
        </Button>
      }
    />
  );
}
