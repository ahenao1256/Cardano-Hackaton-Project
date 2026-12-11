"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

const FULL_NAME_KEY = { en: "enFull", es: "esFull" } as const;

export function LocaleSwitcher({ className }: { className?: string }) {
  const t = useTranslations("LocaleSwitcher");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const changeLocale = (next: AppLocale) => {
    if (next === locale) return;
    startTransition(() => {
      router.replace(pathname, { locale: next });
    });
  };

  return (
    <div
      role="group"
      aria-label={t("label")}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5",
        isPending && "opacity-70",
        className,
      )}
    >
      {routing.locales.map((item) => {
        const active = item === locale;
        return (
          <button
            key={item}
            type="button"
            lang={item}
            aria-pressed={active}
            aria-label={t(FULL_NAME_KEY[item])}
            onClick={() => changeLocale(item)}
            className={cn(
              "inline-flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-md px-2 font-mono text-xs font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              active
                ? "bg-popover text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(item)}
          </button>
        );
      })}
    </div>
  );
}
