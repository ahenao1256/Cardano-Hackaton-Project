import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { shortenHash } from "@/lib/data/display";
import { SectionHeading } from "./section-heading";
import { PROOF_TXS, proofTxUrl } from "./proof-links";

const TX_NAMES = ["create", "deposit", "pay", "update", "revoke"] as const;

const CARD = "flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:p-6";
const VALUE = "font-mono text-4xl leading-10 font-semibold tracking-tight tabular-nums";

export function Metrics() {
  const t = useTranslations("Landing.metrics");

  return (
    <section aria-labelledby="metrics-title" className="mx-auto w-full max-w-6xl px-4 py-16 md:px-8 md:py-24">
      <SectionHeading id="metrics-title" eyebrow={t("eyebrow")} title={t("title")} />

      <ul className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <li className={CARD}>
          <p className={VALUE}>{t("tests.value")}</p>
          <p className="font-medium">{t("tests.label")}</p>
          <p className="text-sm leading-6 text-muted-foreground">{t("tests.detail")}</p>
        </li>

        <li className={CARD}>
          <p className={VALUE}>{t("txs.value")}</p>
          <p className="font-medium">{t("txs.label")}</p>
          <ul className="flex flex-wrap gap-2" aria-label={t("txs.label")}>
            {TX_NAMES.map((name) => (
              <li
                key={name}
                className="rounded-md border border-border bg-popover px-2 py-0.5 font-mono text-xs text-foreground"
              >
                {t(`txs.list.${name}`)}
              </li>
            ))}
          </ul>
          <p className="text-sm leading-6 text-muted-foreground">{t("txs.detail")}</p>
        </li>

        <li className={`${CARD} md:col-span-2 lg:col-span-1`}>
          <p className={VALUE}>{t("live.value")}</p>
          <p className="font-medium">{t("live.label")}</p>
          <p className="text-sm leading-6 text-muted-foreground">{t("live.detail")}</p>
          <ul className="flex flex-col gap-2">
            {PROOF_TXS.map(({ key, hash }) => {
              const label = t(`live.${key}`);
              const short = shortenHash(hash);
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                  <span>{label}</span>
                  <a
                    href={proofTxUrl(hash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={hash}
                    aria-label={t("live.viewTx", { label, hash: short })}
                    className="inline-flex min-h-6 items-center gap-1 rounded-sm font-mono text-primary-soft underline-offset-4 transition-colors duration-200 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {short}
                    <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
                  </a>
                </li>
              );
            })}
          </ul>
        </li>
      </ul>
    </section>
  );
}
