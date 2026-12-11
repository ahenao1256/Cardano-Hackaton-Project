"use client";

import { Check, Copy, Landmark, Plus, PiggyBank, ShieldOff, Vault as VaultIcon, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useVaultActions, type OnChainVault } from "@/lib/chain";
import { displayDestination } from "@/lib/data/display";
import { QUOTA_LEVEL, formatTada, getQuota, type QuotaLevel } from "@/lib/data/quota";
import { cn } from "@/lib/utils";
import { shortenTokenName } from "@/lib/vault-actions/chain-errors";
import { ConnectWalletCta } from "./connect-wallet-cta";
import { DepositDialog } from "./deposit-dialog";
import { usePeriodText } from "./period-text";
import { RevokeVaultDialog } from "./revoke-vault-dialog";
import { WALLET_GATE, useWalletGate } from "./wallet-gate";

const COPIED_FEEDBACK_MS = 1_500;

const FILL_BY_LEVEL: Record<QuotaLevel, string> = {
  [QUOTA_LEVEL.normal]: "bg-primary",
  [QUOTA_LEVEL.warning]: "bg-warning",
  [QUOTA_LEVEL.exhausted]: "bg-destructive-soft",
};

// Sección "Tus bóvedas" del panel: las bóvedas on-chain cuyo dueño es la wallet conectada.
export function OwnedVaults() {
  const t = useTranslations("vaultActions.owned");
  const gate = useWalletGate();
  const { ownedVaults, isLoadingVaults } = useVaultActions();
  const titleId = useId();
  const hasVaults = gate === WALLET_GATE.ready && !isLoadingVaults && ownedVaults.length > 0;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-xl leading-7 font-semibold tracking-tight">
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {hasVaults ? (
          <Button asChild variant="outline">
            <Link href="/app/vault/new">
              <Plus aria-hidden="true" />
              {t("createAnother")}
            </Link>
          </Button>
        ) : null}
      </header>

      {gate === WALLET_GATE.pending || (gate === WALLET_GATE.ready && isLoadingVaults) ? (
        <OwnedVaultsSkeleton />
      ) : gate !== WALLET_GATE.ready ? (
        <EmptyState
          icon={<Wallet aria-hidden="true" className="size-6 text-primary-soft" />}
          title={t("noWalletTitle")}
          body={gate === WALLET_GATE.wrongNetwork ? t("wrongNetwork") : t("noWalletBody")}
          action={gate === WALLET_GATE.disconnected ? <ConnectWalletCta /> : null}
        />
      ) : ownedVaults.length === 0 ? (
        <EmptyState
          icon={<VaultIcon aria-hidden="true" className="size-6 text-primary-soft" />}
          title={t("emptyTitle")}
          body={t("emptyBody")}
          action={
            <Button asChild variant="iridescent">
              <Link href="/app/vault/new">
                <Plus aria-hidden="true" />
                {t("createCta")}
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {ownedVaults.map((vault) => (
            <li key={vault.tokenName} className="flex">
              <OwnedVaultCard vault={vault} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function OwnedVaultCard({ vault }: { vault: OnChainVault }) {
  const t = useTranslations("vaultActions");
  const locale = useLocale();
  const labelId = useId();
  const periodText = usePeriodText();
  // Fuera del periodo vigente el gasto ya se reinició, aunque el datum aún no lo diga.
  const [now] = useState(() => Date.now());
  const spent = vault.periodEnd > now ? vault.spent : 0;
  const { percent, level } = getQuota(spent, vault.maxSpend);
  const period = periodText(vault.periodMs);
  const token = shortenTokenName(vault.tokenName);

  return (
    <Card className="w-full gap-5 rounded-xl [--card-spacing:--spacing(6)]" aria-labelledby={labelId}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle id={labelId} className="flex items-center gap-2 text-base font-semibold">
          <Landmark aria-hidden="true" className="size-4 text-primary-soft" />
          {t("owned.vaultLabel", { token })}
        </CardTitle>
        <CopyTokenButton tokenName={vault.tokenName} />
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-label text-muted-foreground">{t("owned.balance")}</p>
          <p className="font-mono text-2xl leading-8 font-semibold tabular-nums">
            {formatTada(vault.balance, locale)}
            <span className="ml-2 text-base font-normal text-muted-foreground">{t("unit")}</span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-muted-foreground">{t("owned.spent")}</span>
            <span className="font-mono tabular-nums">
              {t("owned.spentValue", {
                spent: formatTada(spent, locale),
                limit: formatTada(vault.maxSpend, locale),
              })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t("owned.spent")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={t("owned.spentValue", {
              spent: formatTada(spent, locale),
              limit: formatTada(vault.maxSpend, locale),
            })}
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn(
                "h-full w-full origin-left rounded-full transition-transform duration-300 ease-(--ease-out-expo) motion-reduce:transition-none",
                FILL_BY_LEVEL[level],
              )}
              style={{ transform: `scaleX(${percent / 100})` }}
            />
          </div>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{t("owned.budgetPer", { period })}</span>
            <span aria-hidden="true">·</span>
            <span>{t("owned.maxFee", { amount: formatTada(vault.maxFee, locale) })}</span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-label text-muted-foreground">
            {t("owned.destinations", { count: vault.allowedDestinations.length })}
          </p>
          <ul className="flex flex-wrap gap-2">
            {vault.allowedDestinations.map((destination) => (
              <li
                key={destination}
                title={destination}
                className="max-w-full truncate rounded-md border border-border bg-popover/60 px-2 py-1 font-mono text-xs"
              >
                {displayDestination(destination)}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>

      <CardFooter className="mt-auto flex flex-wrap justify-end gap-2 border-t bg-transparent">
        <DepositDialog
          vault={vault}
          trigger={
            <Button type="button" variant="outline">
              <PiggyBank aria-hidden="true" />
              {t("owned.deposit")}
            </Button>
          }
        />
        <RevokeVaultDialog
          vault={vault}
          trigger={
            <Button type="button" variant="destructive">
              <ShieldOff aria-hidden="true" />
              {t("owned.revoke")}
            </Button>
          }
        />
      </CardFooter>
    </Card>
  );
}

function CopyTokenButton({ tokenName }: { tokenName: string }) {
  const t = useTranslations("vaultActions.owned");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(tokenName);
      setCopied(true);
      toast.success(t("toastCopied"));
    } catch {
      toast.error(t("toastCopyFailed"));
    }
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={() => void copy()} aria-label={t("copyToken")}>
      {copied ? <Check aria-hidden="true" className="text-primary-soft" /> : <Copy aria-hidden="true" />}
      <span className="font-mono text-xs text-muted-foreground">{t("token")}</span>
    </Button>
  );
}

type EmptyStateProps = {
  icon: React.ReactNode;
  title: string;
  body: string;
  action: React.ReactNode;
};

function EmptyState({ icon, title, body, action }: EmptyStateProps) {
  return (
    <Card className="items-center gap-3 rounded-xl px-6 text-center [--card-spacing:--spacing(8)]">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted">{icon}</div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="max-w-prose text-sm text-muted-foreground">{body}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </Card>
  );
}

function OwnedVaultsSkeleton() {
  const t = useTranslations("vaultActions.owned");
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <Card className="gap-5 rounded-xl [--card-spacing:--spacing(6)] lg:max-w-[calc(50%-0.5rem)]" aria-hidden="true">
        <div className="flex justify-between px-6">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-6 w-16" />
        </div>
        <div className="flex flex-col gap-3 px-6">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-4 w-56" />
        </div>
      </Card>
    </div>
  );
}
