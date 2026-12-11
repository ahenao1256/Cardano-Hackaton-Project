"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { periodHours, periodUnitOf } from "@/lib/vault-actions/form";

/** Nombre del periodo ("día", "semana"…) o "N horas" si la duración no es estándar. */
export function usePeriodText() {
  const t = useTranslations("vaultActions.period");
  return useCallback(
    (periodMs: number) => {
      const unit = periodUnitOf(periodMs);
      return unit === null ? t("hours", { count: periodHours(periodMs) }) : t(unit);
    },
    [t],
  );
}
