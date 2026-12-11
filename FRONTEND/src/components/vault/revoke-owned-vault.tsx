"use client";

import { ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useVaultActions } from "@/lib/chain";
import { RevokeVaultDialog } from "./revoke-vault-dialog";
import { WALLET_GATE, useWalletGate } from "./wallet-gate";

/** Primera bóveda propia de la wallet conectada, o null si no hay wallet lista o bóvedas. */
function useFirstOwnedVault() {
  const gate = useWalletGate();
  const { ownedVaults } = useVaultActions();
  return gate === WALLET_GATE.ready ? (ownedVaults[0] ?? null) : null;
}

/** Botón Revocar del panel: abre la confirmación si hay una bóveda propia; si no, muestra `fallback`. */
export function RevokeOwnedVaultButton({ label, fallback }: { label: string; fallback: ReactNode }) {
  const vault = useFirstOwnedVault();
  if (vault === null) return <>{fallback}</>;
  return (
    <RevokeVaultDialog
      vault={vault}
      trigger={
        <Button type="button" variant="destructive">
          <ShieldOff aria-hidden="true" />
          {label}
        </Button>
      }
    />
  );
}

/** Acceso a Revocar en la topbar; solo aparece cuando la wallet tiene una bóveda. */
export function TopbarRevokeButton() {
  const t = useTranslations("vaultActions.revoke");
  const vault = useFirstOwnedVault();
  if (vault === null) return null;
  return (
    <RevokeVaultDialog
      vault={vault}
      trigger={
        <Button
          type="button"
          variant="outline"
          className="px-3 text-destructive-soft hover:text-destructive-soft sm:px-4"
          aria-label={t("topbar")}
        >
          <ShieldOff aria-hidden="true" />
          <span className="hidden lg:inline">{t("topbar")}</span>
        </Button>
      }
    />
  );
}
