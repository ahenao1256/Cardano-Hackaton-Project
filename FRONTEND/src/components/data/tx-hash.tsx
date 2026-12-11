"use client";

import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { shortenHash, txExplorerUrl } from "@/lib/data/display";
import type { AgentLog } from "@/lib/data/types";

/**
 * Hash de un pago, abreviado. Si es real enlaza a Cardanoscan (preprod) en otra pestaña;
 * si es simulado queda como texto marcado, porque no existe en la cadena.
 */
export function TxHash({ log }: { log: Pick<AgentLog, "txHash" | "simulated"> }) {
  const t = useTranslations("Dashboard");

  if (log.txHash === null) return <>{t("noTx")}</>;

  const short = shortenHash(log.txHash);
  const href = txExplorerUrl(log);

  if (href === null) {
    return (
      <>
        <span className="font-mono">{short}</span> ({t("simulatedTx")})
      </>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("viewOnExplorer", { hash: short })}
      title={log.txHash}
      className="inline-flex items-center gap-1 rounded-sm font-mono text-primary-soft underline-offset-4 transition-colors duration-200 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {short}
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}
