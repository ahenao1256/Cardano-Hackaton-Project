"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { MAX_DESTINATIONS, MIN_DEPOSIT_ADA, type FormErrorCode } from "@/lib/vault-actions/form";

/** Texto traducido de un error de validación, con sus límites ya puestos. */
export function useValidationText() {
  const t = useTranslations("vaultActions.validation");
  return useCallback(
    (code: FormErrorCode) => t(code, { max: MAX_DESTINATIONS, min: MIN_DEPOSIT_ADA }),
    [t],
  );
}
