"use client";

import { CircleAlert, Loader2, PiggyBank } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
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
import { chainErrorCode, shortenTokenName } from "@/lib/vault-actions/chain-errors";
import { COLLATERAL_ADA, validateAmount, type FormErrorCode } from "@/lib/vault-actions/form";
import { AmountInput } from "./amount-input";
import { ChainErrorAlert, useTxToasts } from "./tx-feedback";
import { useValidationText } from "./validation-text";

type DepositDialogProps = {
  vault: OnChainVault;
  trigger: ReactNode;
};

export function DepositDialog({ vault, trigger }: DepositDialogProps) {
  const t = useTranslations("vaultActions");
  const locale = useLocale();
  const { deposit } = useVaultActions();
  const toasts = useTxToasts();
  const validationText = useValidationText();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [invalid, setInvalid] = useState<FormErrorCode | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ChainErrorCode | null>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  async function submit() {
    if (pending) return;
    const result = validateAmount(amount);
    if (!result.ok) {
      setInvalid(result.error);
      return;
    }
    setInvalid(null);
    setPending(true);
    setError(null);
    try {
      const tx = await deposit(vault.tokenName, result.value);
      toasts.success(t("deposit.toastSuccess"), tx, t("deposit.toastAmount", { amount: formatTada(result.value, locale) }));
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
        if (pending) return;
        setOpen(next);
        if (next) {
          setAmount("");
          setInvalid(null);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent closeLabel={t("close")} showCloseButton={!pending} className="gap-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg leading-7 font-semibold">{t("deposit.title")}</DialogTitle>
          <DialogDescription>
            {t("deposit.description", { token: shortenTokenName(vault.tokenName) })}
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          id={`${inputId}-form`}
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor={inputId} className="text-sm font-medium">
            {t("deposit.amountLabel")}
          </label>
          <AmountInput
            id={inputId}
            value={amount}
            onChange={(value) => {
              setAmount(value);
              if (invalid) setInvalid(null);
            }}
            unit={t("unit")}
            disabled={pending}
            invalid={invalid !== null}
            describedBy={invalid ? `${hintId} ${errorId}` : hintId}
            autoFocus
          />
          <p id={hintId} className="text-xs text-muted-foreground">
            {t("deposit.amountHint", { collateral: COLLATERAL_ADA })}
          </p>
          {invalid ? (
            <p id={errorId} className="flex items-center gap-1.5 text-xs text-foreground">
              <CircleAlert aria-hidden="true" className="size-3.5 shrink-0 text-destructive-soft" />
              {validationText(invalid)}
            </p>
          ) : null}
        </form>

        {pending ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("pendingHint")}
          </p>
        ) : null}
        {error ? <ChainErrorAlert code={error} /> : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              {t("cancel")}
            </Button>
          </DialogClose>
          <Button type="submit" form={`${inputId}-form`} disabled={pending} aria-busy={pending}>
            {pending ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <PiggyBank aria-hidden="true" />
            )}
            {pending ? t("waitingWallet") : t("deposit.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
