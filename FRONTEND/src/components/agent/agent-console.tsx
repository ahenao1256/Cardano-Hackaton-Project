"use client";

import { Loader2, RotateCcw, RotateCw, ServerCrash, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { QuotaBar } from "@/components/dashboard/quota-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { classifyTaskError, mergeRunLogs, summarizeRun } from "@/lib/data/agent-console";
import { useResetDemo, useRunAgentTask, useVault } from "@/lib/data/hooks";
import { formatTada } from "@/lib/data/quota";
import type { AgentLog, AgentTaskInput } from "@/lib/data/types";
import { AgentLogStream } from "./agent-log-stream";
import { RunOutcomeCard, type RunOutcomeData } from "./run-outcome";
import { TaskForm } from "./task-form";

// Contenedor cliente de la consola: formulario, resultado (región aria-live), registro de la
// sesión y presupuesto del periodo.
export function AgentConsole() {
  const t = useTranslations("Agent");
  const runTask = useRunAgentTask();
  const [outcome, setOutcome] = useState<RunOutcomeData | null>(null);
  const [sessionLogs, setSessionLogs] = useState<AgentLog[]>([]);
  const runCounter = useRef(0);

  function execute(input: AgentTaskInput) {
    const startedAt = performance.now();
    setOutcome(null);
    runTask.mutate(input, {
      onSuccess: (result) => {
        runCounter.current += 1;
        setSessionLogs((previous) => mergeRunLogs(previous, result.logs));
        setOutcome({
          runId: runCounter.current,
          summary: summarizeRun(result.logs),
          agentResponse: result.agentResponse,
          attack: input.simulateAttack,
          elapsedMs: performance.now() - startedAt,
        });
      },
    });
  }

  const pending = runTask.isPending ? (runTask.variables.simulateAttack ? "attack" : "run") : null;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <Card className="gap-6 rounded-xl [--card-spacing:--spacing(6)]">
          <CardContent>
            <TaskForm
              pending={pending}
              onRun={(prompt) => execute({ prompt, simulateAttack: false })}
              onAttack={(prompt) => execute({ prompt, simulateAttack: true })}
            />
          </CardContent>
        </Card>

        <section aria-labelledby="agent-result-title" className="flex flex-col gap-3">
          <h2 id="agent-result-title" className="text-label text-muted-foreground">
            {t("resultTitle")}
          </h2>
          {/* Región viva: anuncia "ejecutando", el resultado o el error. */}
          <div aria-live="polite" aria-atomic="true" aria-busy={runTask.isPending}>
            {runTask.isPending ? (
              <RunningState attack={pending === "attack"} />
            ) : runTask.isError ? (
              <TaskError
                error={runTask.error}
                retrying={runTask.isPending}
                onRetry={() => {
                  if (runTask.variables) execute(runTask.variables);
                }}
              />
            ) : outcome ? (
              <RunOutcomeCard {...outcome} />
            ) : (
              <p className="rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
                {t("resultIdle")}
              </p>
            )}
          </div>
        </section>

        <AgentLogStream logs={sessionLogs} />
      </div>

      <div className="order-first min-w-0 lg:order-last">
        <BudgetCard
          onReset={() => {
            setSessionLogs([]);
            setOutcome(null);
            runTask.reset();
          }}
        />
      </div>
    </div>
  );
}

// Pasado este tiempo, lo normal es que el backend esté esperando a que se confirme en la
// cadena un pago anterior (puede tardar hasta ~75 s): se avisa para que no parezca colgado.
const SLOW_RUN_HINT_MS = 10_000;

function RunningState({ attack }: { attack: boolean }) {
  const t = useTranslations("Agent");
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_RUN_HINT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-popover/40 px-5 py-6 text-sm">
      <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin text-primary-soft motion-reduce:animate-none" />
      <div className="flex flex-col gap-1">
        <span>{attack ? t("attacking") : t("running")}</span>
        {slow ? <span className="text-muted-foreground">{t("slowRunHint")}</span> : null}
      </div>
    </div>
  );
}

type TaskErrorProps = { error: unknown; retrying: boolean; onRetry: () => void };

function TaskError({ error, retrying, onRetry }: TaskErrorProps) {
  const t = useTranslations("Agent");
  const { kind, detail } = classifyTaskError(error);

  return (
    <div role="alert" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-start sm:p-6">
      <ServerCrash aria-hidden="true" className="size-6 shrink-0 text-destructive-soft" />
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-lg leading-7 font-semibold">{t(`taskError.${kind}.title`)}</h3>
        <p className="max-w-prose text-sm text-muted-foreground">{t(`taskError.${kind}.description`)}</p>
        {detail ? (
          <p className="font-mono text-xs break-words text-muted-foreground">{t("errorDetail", { detail })}</p>
        ) : null}
        <div className="pt-2">
          <Button type="button" onClick={onRetry} disabled={retrying}>
            {retrying ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <RotateCw aria-hidden="true" />
            )}
            {retrying ? t("retrying") : t("retry")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BudgetCard({ onReset }: { onReset: () => void }) {
  const t = useTranslations("Agent");
  const locale = useLocale();
  const vault = useVault();
  const reset = useResetDemo();

  return (
    <Card className="gap-5 rounded-xl [--card-spacing:--spacing(6)] lg:sticky lg:top-24">
      <CardHeader className="gap-1">
        <CardTitle className="text-lg leading-7 font-semibold">
          <h2>{t("quotaTitle")}</h2>
        </CardTitle>
        {reset.available ? (
          <CardDescription className="text-muted-foreground">{t("resetHint")}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {vault.data ? (
          <QuotaBar spent={vault.data.spentInPeriod} limit={vault.data.periodLimit} />
        ) : vault.isPending ? (
          <div className="flex flex-col gap-3" aria-hidden="true">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-48 max-w-full" />
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ServerCrash aria-hidden="true" className="size-4 shrink-0 text-destructive-soft" />
            {t("quotaUnavailable")}
          </p>
        )}

        {reset.available ? (
          <Button
            type="button"
            variant="outline"
            disabled={reset.isPending}
            onClick={() =>
              reset.mutate(undefined, {
                onSuccess: (fresh) => {
                  onReset();
                  toast.success(t("toastReset", { amount: formatTada(fresh.periodLimit, locale) }), {
                    icon: <Sparkles aria-hidden="true" className="size-4" />,
                  });
                },
                onError: () => toast.error(t("toastResetFailed")),
              })
            }
          >
            {reset.isPending ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            {reset.isPending ? t("resetting") : t("resetDemo")}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
