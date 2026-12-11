"use client";

import { Flame, Loader2, ShieldOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useVaultActions, type ChainErrorCode, type OnChainVault } from "@/lib/chain";
import { formatTada } from "@/lib/data/quota";
import { chainErrorCode } from "@/lib/vault-actions/chain-errors";
import { ChainErrorAlert, useTxToasts } from "./tx-feedback";

type RevokeVaultDialogProps = {
  vault: OnChainVault;
  /** Botón que abre el diálogo; Radix le devuelve el foco al cerrar. */
  trigger: ReactNode;
};

// Confirmación de peligro: revocar quema el NFT y devuelve todo al dueño. No se puede deshacer.
export function RevokeVaultDialog({ vault, trigger }: RevokeVaultDialogProps) {
  const t = useTranslations("vaultActions");
  const locale = useLocale();
  const { revoke } = useVaultActions();
  const toasts = useTxToasts();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ChainErrorCode | null>(null);
  const amount = formatTada(vault.balance, locale);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const result = await revoke(vault.tokenName);
      toasts.success(t("revoke.toastSuccess"), result, t("revoke.toastAmount", { amount }));
      setOpen(false);
    } catch (caught) {
      setError(chainErrorCode(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Mientras la wallet firma no se cierra: el resultado tiene que verse.
        if (pending) return;
        setOpen(next);
        if (next) setError(null);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent closeLabel={t("close")} showCloseButton={!pending} className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg leading-7 font-semibold">
            <ShieldOff aria-hidden="true" className="size-5 text-destructive-soft" />
            {t("revoke.title")}
          </DialogTitle>
          <DialogDescription>{t("revoke.description")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
            <Flame aria-hidden="true" className="size-4 shrink-0 text-destructive-soft" />
            <span className="font-mono tabular-nums">{t("revoke.returns", { amount })}</span>
          </p>
          <p className="text-sm text-muted-foreground">{t("revoke.irreversible")}</p>
          {pending ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t("pendingHint")}
            </p>
          ) : null}
          {error ? <ChainErrorAlert code={error} /> : null}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              {t("cancel")}
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" onClick={() => void confirm()} disabled={pending} aria-busy={pending}>
            {pending ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <ShieldOff aria-hidden="true" />
            )}
            {pending ? t("waitingWallet") : t("revoke.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
