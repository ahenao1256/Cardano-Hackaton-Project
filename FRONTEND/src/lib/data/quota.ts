export const QUOTA_LEVEL = {
  normal: "normal",
  /** Gasto ≥ 80 % del tope. */
  warning: "warning",
  /** Gasto ≥ 100 % del tope. */
  exhausted: "exhausted",
} as const;

export type QuotaLevel = (typeof QUOTA_LEVEL)[keyof typeof QUOTA_LEVEL];

const WARNING_RATIO = 0.8;

export function getQuota(spent: number, limit: number): { percent: number; level: QuotaLevel } {
  if (limit <= 0) return { percent: 100, level: QUOTA_LEVEL.exhausted };

  const ratio = spent / limit;
  const percent = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  const level =
    ratio >= 1 ? QUOTA_LEVEL.exhausted : ratio >= WARNING_RATIO ? QUOTA_LEVEL.warning : QUOTA_LEVEL.normal;
  return { percent, level };
}

/** Monto en tADA según el locale: mínimo 2 decimales y hasta 6 (la precisión del lovelace). */
export function formatTada(amount: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(amount);
}
