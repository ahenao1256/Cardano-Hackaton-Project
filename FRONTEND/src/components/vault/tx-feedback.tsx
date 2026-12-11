"use client";

import { CircleAlert, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { toast } from "sonner";
import type { ChainErrorCode, TxResult } from "@/lib/chain";
import { COLLATERAL_ADA } from "@/lib/vault-actions/form";

/** Enlace al explorador de preprod para una transacción confirmada. */
export function ExplorerLink({ result }: { result: TxResult }) {
  const t = useTranslations("vaultActions");
  return (
    <a
      href={result.explorerUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-primary-soft underline-offset-4 hover:underline"
    >
      {t("viewTx")}
      <ExternalLink aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{t("opensInNewTab")}</span>
    </a>
  );
}

/** Toast de transacción confirmada, con enlace al explorador. Los errores se muestran en línea. */
export function useTxToasts() {
  const success = useCallback((title: string, result: TxResult, detail?: string) => {
    toast.success(title, {
      description: (
        <span className="flex flex-col gap-1">
          {detail ? <span>{detail}</span> : null}
          <ExplorerLink result={result} />
        </span>
      ),
    });
  }, []);

  return { success };
}

/** Aviso en línea del error de la última transacción, dentro del formulario o del diálogo. */
export function ChainErrorAlert({ code }: { code: ChainErrorCode }) {
  const t = useTranslations("vaultActions");
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive-soft/40 bg-destructive-soft/10 px-3 py-2.5 text-sm text-foreground"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive-soft" />
      <span>
        <span className="font-medium">{t("txFailed")}.</span>{" "}
        {t(`errors.${code}`, { collateral: COLLATERAL_ADA })}
      </span>
    </p>
  );
}
