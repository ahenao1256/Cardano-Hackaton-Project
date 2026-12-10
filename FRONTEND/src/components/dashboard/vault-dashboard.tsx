"use client";

import { Loader2, RotateCw, ServerCrash, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DATA_ERROR, isDataSourceError } from "@/lib/data/errors";
import { useAgentLogs, useVault } from "@/lib/data/hooks";
import { DestinationsCard } from "./destinations-card";
import { RecentPayments } from "./recent-payments";
import { VaultCard } from "./vault-card";

// Contenedor cliente del panel: une la bóveda y los logs (polling de 2 s) con sus estados.
export function VaultDashboard() {
  const vault = useVault();
  const logs = useAgentLogs();

  if (vault.isPending) return <DashboardSkeleton />;

  if (vault.isError && vault.data === undefined) {
    return (
      <BackendError
        invalid={isDataSourceError(vault.error) && vault.error.code === DATA_ERROR.invalidResponse}
        retrying={vault.isFetching}
        onRetry={() => {
          void vault.refetch();
          void logs.refetch();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {vault.isError ? <ConnectionLost /> : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <VaultCard vault={vault.data} />
        </div>
        <DestinationsCard destinations={vault.data.allowedDestinations} />
      </div>
      <RecentPayments
        logs={logs.data ?? []}
        fallback={
          logs.isPending ? (
            <PaymentsSkeleton />
          ) : logs.isError && logs.data === undefined ? (
            <LogsError retrying={logs.isFetching} onRetry={() => void logs.refetch()} />
          ) : undefined
        }
      />
    </div>
  );
}

function ConnectionLost() {
  const t = useTranslations("Dashboard");
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-warning">
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      {t("connectionLost")}
    </p>
  );
}

type RetryProps = { retrying: boolean; onRetry: () => void };

function RetryButton({ retrying, onRetry, variant }: RetryProps & { variant: "default" | "outline" }) {
  const t = useTranslations("Dashboard");
  return (
    <Button type="button" variant={variant} onClick={onRetry} disabled={retrying}>
      {retrying ? (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      ) : (
        <RotateCw aria-hidden="true" />
      )}
      {retrying ? t("retrying") : t("retry")}
    </Button>
  );
}

function BackendError({ invalid, ...retry }: RetryProps & { invalid: boolean }) {
  const t = useTranslations("Dashboard");
  return (
    <Card role="alert" className="items-start gap-4 rounded-xl [--card-spacing:--spacing(6)]">
      <div className="flex flex-col gap-4 px-6 sm:flex-row sm:items-start">
        <ServerCrash aria-hidden="true" className="size-6 shrink-0 text-destructive-soft" />
        <div className="flex flex-col gap-2">
          <h2 className="text-lg leading-7 font-semibold">{t("errorTitle")}</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            {invalid ? t("errorInvalid") : t("errorDescription")}
          </p>
          <div className="pt-2">
            <RetryButton variant="default" {...retry} />
          </div>
        </div>
      </div>
    </Card>
  );
}

function LogsError(retry: RetryProps) {
  const t = useTranslations("Dashboard");
  return (
    <div role="alert" className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ServerCrash aria-hidden="true" className="size-4 shrink-0 text-destructive-soft" />
        {t("logsError")}
      </p>
      <RetryButton variant="outline" {...retry} />
    </div>
  );
}

function PaymentsSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  const t = useTranslations("Dashboard");
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">
        {t("loading")}
      </span>
      <div className="grid gap-6 lg:grid-cols-3" aria-hidden="true">
        <Card className="gap-6 rounded-xl [--card-spacing:--spacing(6)] lg:col-span-2">
          <div className="flex items-center justify-between px-6">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <div className="flex flex-col gap-3 px-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-64 max-w-full" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-5 w-48" />
          </div>
        </Card>
        <Card className="gap-4 rounded-xl [--card-spacing:--spacing(6)]">
          <div className="flex flex-col gap-2 px-6">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-4 w-full" />
          </div>
          <div className="px-6">
            <Skeleton className="h-12 w-full" />
          </div>
        </Card>
      </div>
      <Card className="gap-4 rounded-xl [--card-spacing:--spacing(6)]" aria-hidden="true">
        <div className="px-6">
          <Skeleton className="h-7 w-40" />
        </div>
        <div className="px-6">
          <PaymentsSkeleton />
        </div>
      </Card>
    </div>
  );
}
