"use client";

import { AlertTriangle, Ban, ShieldCheck, ShieldOff, ShieldX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { QUOTA_LEVEL, getQuota } from "@/lib/data/quota";
import type { Vault } from "@/lib/data/types";
import { RevokeOwnedVaultButton } from "@/components/vault/revoke-owned-vault";
import { QuotaBar } from "./quota-bar";

export function VaultCard({ vault }: { vault: Vault }) {
  const t = useTranslations("Dashboard");
  const revokeHintId = useId();
  const { level } = getQuota(vault.spentInPeriod, vault.periodLimit);

  return (
    <Card className="border-iridescent gap-6 rounded-xl shadow-vault ring-0 [--card-spacing:--spacing(6)]">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-lg leading-7 font-semibold">{t("vaultTitle")}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {level === QUOTA_LEVEL.warning ? (
            <Badge variant="outline" className="h-6 gap-1.5 border-warning/40 bg-warning/10 px-2.5 text-warning">
              <AlertTriangle aria-hidden="true" />
              {t("nearLimit")}
            </Badge>
          ) : null}
          {level === QUOTA_LEVEL.exhausted ? (
            <Badge
              variant="outline"
              className="h-6 gap-1.5 border-destructive-soft/40 bg-destructive-soft/10 px-2.5 text-destructive-soft"
            >
              <ShieldX aria-hidden="true" />
              {t("limitReached")}
            </Badge>
          ) : null}
          {vault.isRevoked ? (
            <Badge variant="outline" className="h-6 gap-1.5 bg-muted px-2.5 text-muted-foreground">
              <Ban aria-hidden="true" />
              {t("statusRevoked")}
            </Badge>
          ) : (
            <Badge variant="outline" className="h-6 gap-1.5 border-primary-soft/40 px-2.5 text-primary-soft">
              <ShieldCheck aria-hidden="true" />
              {t("statusActive")}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {vault.isRevoked ? (
          <p className="text-sm text-muted-foreground">{t("revokedNote")}</p>
        ) : null}
        <QuotaBar spent={vault.spentInPeriod} limit={vault.periodLimit} />
      </CardContent>

      {vault.isRevoked ? null : (
        <CardFooter className="justify-end">
          {/* Con una bóveda propia en la wallet, Revocar abre la confirmación on-chain. */}
          <RevokeOwnedVaultButton
            label={t("revoke")}
            fallback={
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* aria-disabled en vez de disabled: el botón sigue enfocable y el tooltip llega con teclado. */}
                    <Button
                      type="button"
                      variant="destructive"
                      aria-disabled="true"
                      aria-describedby={revokeHintId}
                      className="cursor-not-allowed opacity-50"
                      onClick={(event) => event.preventDefault()}
                    >
                      <ShieldOff aria-hidden="true" />
                      {t("revoke")}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">{t("comingSoon")}</TooltipContent>
                </Tooltip>
                <span id={revokeHintId} className="sr-only">
                  {t("revokeSoon")}
                </span>
              </>
            }
          />
        </CardFooter>
      )}
    </Card>
  );
}
