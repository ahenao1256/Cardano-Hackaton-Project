import { Bot, KeyRound, ShieldCheck, Vault, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { SectionHeading } from "./section-heading";

const STEPS: readonly { key: "create" | "pay" | "check" | "revoke"; icon: LucideIcon }[] = [
  { key: "create", icon: Vault },
  { key: "pay", icon: Bot },
  { key: "check", icon: ShieldCheck },
  { key: "revoke", icon: KeyRound },
];

export function HowItWorks() {
  const t = useTranslations("Landing.how");

  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="mx-auto w-full max-w-6xl scroll-mt-8 px-4 py-16 md:px-8 md:py-24"
    >
      <SectionHeading id="how-title" eyebrow={t("eyebrow")} title={t("title")} />

      <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ key, icon: Icon }, index) => (
          <li key={key} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-popover">
                <Icon aria-hidden="true" className="size-5 text-primary-soft" />
              </span>
              <span aria-hidden="true" className="font-mono text-sm text-muted-foreground tabular-nums">
                0{index + 1}
              </span>
            </div>
            <h3 className="text-lg leading-7 font-semibold">{t(`steps.${key}.title`)}</h3>
            <p className="text-sm leading-6 text-muted-foreground">{t(`steps.${key}.body`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
