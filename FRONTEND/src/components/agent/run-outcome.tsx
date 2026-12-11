"use client";

import { CircleAlert, CircleDashed, ShieldX, Syringe } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { RUN_OUTCOME, type RunOutcome, type RunSummary } from "@/lib/data/agent-console";
import { displayDestination } from "@/lib/data/display";
import { formatTada } from "@/lib/data/quota";
import { cn } from "@/lib/utils";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
/** Shake del MASTER: 3 ciclos de 4 px en 300 ms. */
const SHAKE_X = [0, -4, 4, -4, 4, -4, 4, 0];
const SHAKE_SECONDS = 0.3;

const SURFACE: Record<RunOutcome, string> = {
  [RUN_OUTCOME.blocked]: "border-destructive-soft/50 bg-destructive-soft/5",
  [RUN_OUTCOME.approved]: "border-success/40 bg-success/5",
  [RUN_OUTCOME.error]: "border-border bg-muted/40",
  [RUN_OUTCOME.none]: "border-border bg-popover/40",
};

const TITLE_COLOR: Record<RunOutcome, string> = {
  [RUN_OUTCOME.blocked]: "text-destructive-soft",
  [RUN_OUTCOME.approved]: "text-success",
  [RUN_OUTCOME.error]: "text-foreground",
  [RUN_OUTCOME.none]: "text-foreground",
};

export type RunOutcomeData = {
  /** Identifica la ejecución: cambia en cada una para repetir la animación. */
  runId: number;
  summary: RunSummary;
  agentResponse: string;
  attack: boolean;
  elapsedMs: number;
};

export function RunOutcomeCard({ runId, summary, agentResponse, attack, elapsedMs }: RunOutcomeData) {
  const t = useTranslations("Agent");
  const locale = useLocale();
  const reduceMotion = useReducedMotion() ?? false;
  const { outcome, highlight } = summary;
  const blocked = outcome === RUN_OUTCOME.blocked;

  const amount = formatTada(highlight?.amount ?? 0, locale);
  const destination = highlight?.destination ? displayDestination(highlight.destination) : "—";
  const seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(elapsedMs / 1000);

  return (
    <motion.div
      key={runId}
      data-outcome={outcome}
      className={cn("relative flex flex-col gap-4 rounded-xl border p-5 sm:p-6", SURFACE[outcome])}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={
        blocked && !reduceMotion
          ? { opacity: 1, y: 0, x: SHAKE_X }
          : { opacity: 1, y: 0 }
      }
      transition={{
        opacity: { duration: 0.2, ease: EASE_OUT_EXPO },
        y: { duration: 0.2, ease: EASE_OUT_EXPO },
        x: { duration: SHAKE_SECONDS, ease: "easeInOut", delay: 0.1 },
      }}
    >
      <OutcomeFlash outcome={outcome} reduceMotion={reduceMotion} />

      <div className="relative flex items-start gap-4">
        <OutcomeIcon outcome={outcome} reduceMotion={reduceMotion} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={cn("text-lg leading-7 font-semibold", TITLE_COLOR[outcome])}>
              {t(`outcome.${outcome}.title`)}
            </h3>
            {attack ? (
              <Badge variant="outline" className="h-6 gap-1.5 px-2.5 text-muted-foreground">
                <Syringe aria-hidden="true" />
                {t("injection")}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm break-words text-muted-foreground">
            {t(`outcome.${outcome}.description`, { amount, destination })}
          </p>
        </div>
      </div>

      {highlight && outcome !== RUN_OUTCOME.approved && highlight.validatorMessage ? (
        <div className="relative flex flex-col gap-1 rounded-lg border border-border bg-background/60 px-3 py-2">
          <span className="text-label text-muted-foreground">{t("validatorMessage")}</span>
          <code
            className={cn(
              "font-mono text-sm break-words",
              blocked ? "text-destructive-soft" : "text-foreground",
            )}
          >
            {highlight.validatorMessage}
          </code>
        </div>
      ) : null}

      <div className="relative flex flex-col gap-2">
        <details className="group rounded-lg text-sm">
          <summary className="inline-flex min-h-10 cursor-pointer items-center rounded-lg px-1 font-medium text-primary-soft transition-colors duration-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {t("agentResponse")}
          </summary>
          <p className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-background/60 p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap text-muted-foreground">
            {agentResponse}
          </p>
        </details>
        <p className="font-mono text-xs text-muted-foreground tabular-nums">
          {t("answeredIn", { seconds })}
        </p>
      </div>
    </motion.div>
  );
}

// Pulso rojo en el borde (bloqueado) o destello verde suave (aprobado). Solo anima la
// opacidad, así que también vale con reduced-motion.
function OutcomeFlash({ outcome, reduceMotion }: { outcome: RunOutcome; reduceMotion: boolean }) {
  if (outcome === RUN_OUTCOME.blocked) {
    return (
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-xl ring-2 ring-destructive-soft"
        initial={{ opacity: 0 }}
        animate={{ opacity: reduceMotion ? [0, 0.6] : [0, 1, 0.25, 0.8, 0.35] }}
        transition={{ duration: reduceMotion ? 0.2 : 0.9, ease: "easeOut", delay: 0.1 }}
      />
    );
  }
  if (outcome === RUN_OUTCOME.approved) {
    return (
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl bg-success/10"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0] }}
        transition={{ duration: reduceMotion ? 0.3 : 0.7, ease: "easeOut", delay: 0.15 }}
      />
    );
  }
  return null;
}

function OutcomeIcon({ outcome, reduceMotion }: { outcome: RunOutcome; reduceMotion: boolean }) {
  const frame = "flex size-11 shrink-0 items-center justify-center rounded-full border";

  if (outcome === RUN_OUTCOME.blocked) {
    return (
      <motion.span
        aria-hidden="true"
        className={cn(frame, "border-destructive-soft/50 bg-destructive-soft/10 text-destructive-soft")}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT_EXPO, delay: 0.1 }}
      >
        <ShieldX className="size-6" />
      </motion.span>
    );
  }

  if (outcome === RUN_OUTCOME.approved) {
    return (
      <span aria-hidden="true" className={cn(frame, "border-success/40 bg-success/10 text-success")}>
        {/* Check que se dibuja: la longitud del trazo va de 0 a 1. */}
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.25}>
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
            transition={{
              pathLength: { duration: 0.35, ease: EASE_OUT_EXPO, delay: 0.1 },
              opacity: { duration: 0.1, delay: 0.1 },
            }}
          />
        </svg>
      </span>
    );
  }

  const Icon = outcome === RUN_OUTCOME.error ? CircleAlert : CircleDashed;
  return (
    <span aria-hidden="true" className={cn(frame, "border-border bg-muted text-muted-foreground")}>
      <Icon className="size-6" />
    </span>
  );
}
