"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { QUOTA_LEVEL, formatTada, getQuota, type QuotaLevel } from "@/lib/data/quota";
import { cn } from "@/lib/utils";

const FILL_BY_LEVEL: Record<QuotaLevel, string> = {
  [QUOTA_LEVEL.normal]: "bg-primary",
  [QUOTA_LEVEL.warning]: "bg-warning",
  [QUOTA_LEVEL.exhausted]: "bg-destructive-soft",
};

type QuotaBarProps = {
  spent: number;
  limit: number;
};

// Barra del cupo del periodo: el texto "X / Y tADA" siempre acompaña al color.
export function QuotaBar({ spent, limit }: QuotaBarProps) {
  const t = useTranslations("Dashboard");
  const locale = useLocale();
  const labelId = useId();
  const { percent, level } = getQuota(spent, limit);
  const spentText = formatTada(spent, locale);
  const limitText = formatTada(limit, locale);
  const remainingText = formatTada(Math.max(0, limit - spent), locale);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-label text-muted-foreground" id={labelId}>
        {t("spentThisPeriod")}
      </p>
      <p className="font-mono text-2xl leading-8 font-semibold tabular-nums sm:text-[2rem] sm:leading-10">
        {spentText}
        <span className="text-muted-foreground"> / {limitText}</span>
        <span className="ml-2 text-base font-normal text-muted-foreground">{t("unit")}</span>
      </p>
      <div
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={t("quotaValueText", { spent: spentText, limit: limitText })}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full w-full origin-left rounded-full transition-[transform,background-color] duration-300 ease-(--ease-out-expo) motion-reduce:transition-none",
            FILL_BY_LEVEL[level],
          )}
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
        <span>{t("remaining", { amount: remainingText })}</span>
        <span className="font-mono tabular-nums">
          {new Intl.NumberFormat(locale, { style: "percent" }).format(percent / 100)}
        </span>
      </div>
    </div>
  );
}
