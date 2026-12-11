import { CircleCheck, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { PaymentStatusBadge } from "@/components/dashboard/payment-status-badge";
import { QuotaBar } from "@/components/dashboard/quota-bar";
import { formatTada } from "@/lib/data/quota";
import { PAYMENT_STATUS } from "@/lib/data/types";
import { DEMO_PAYMENTS, DEMO_RULES, DEMO_SCENARIO } from "@/lib/landing/attack-demo";

const EXAMPLE_BALANCE = 120;

/**
 * Mini panel ilustrativo del hero: muestra lo que ve el dueño en la app con los
 * mismos números de la demo del ataque. No lee datos reales.
 */
export function VaultPreview() {
  const t = useTranslations("Landing.preview");
  const tUnit = useTranslations("Dashboard");
  const locale = useLocale();
  const legit = DEMO_PAYMENTS[DEMO_SCENARIO.legit];
  const attack = DEMO_PAYMENTS[DEMO_SCENARIO.attack];

  return (
    <figure className="relative">
      <div
        aria-hidden="true"
        className="animate-iridescent-drift pointer-events-none absolute -inset-6 rounded-[2rem] bg-iridescent opacity-15 blur-3xl"
      />
      <div className="relative flex flex-col gap-5 rounded-xl border-iridescent p-5 shadow-vault sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 text-label text-muted-foreground">
            <Lock aria-hidden="true" className="size-3.5 text-primary-soft" />
            {t("label")}
          </p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-popover px-2.5 py-0.5 text-xs font-medium text-foreground">
            <CircleCheck aria-hidden="true" className="size-3.5 text-primary-soft" />
            {t("status")}
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{t("balance")}</p>
          <p className="font-mono text-3xl leading-9 font-semibold tabular-nums">
            {formatTada(EXAMPLE_BALANCE, locale)}
            <span className="ml-2 text-base font-normal text-muted-foreground">{tUnit("unit")}</span>
          </p>
        </div>

        <QuotaBar spent={DEMO_RULES.spent} limit={DEMO_RULES.maxSpend} />

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-label text-muted-foreground">{t("destinations")}</p>
          <p className="flex min-w-0 items-center justify-between gap-3 text-sm">
            <span>{t("service")}</span>
            <span className="truncate font-mono text-muted-foreground">{legit.destination}</span>
          </p>
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <p className="text-label text-muted-foreground">{t("latest")}</p>
          <ul className="flex flex-col gap-3 text-sm">
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="font-mono tabular-nums">{formatTada(legit.amount, locale)} tADA</span>
                <span className="text-muted-foreground"> · {t("service")}</span>
              </span>
              <PaymentStatusBadge status={PAYMENT_STATUS.approved} />
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="font-mono tabular-nums">{formatTada(attack.amount, locale)} tADA</span>
                <span className="font-mono text-muted-foreground"> · {attack.destination}</span>
              </span>
              <PaymentStatusBadge status={PAYMENT_STATUS.blocked} />
            </li>
          </ul>
        </div>
      </div>
      <figcaption className="sr-only">{t("caption")}</figcaption>
    </figure>
  );
}
