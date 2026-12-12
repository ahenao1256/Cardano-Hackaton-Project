"use client";

import { Bot, CircleCheck, CircleDashed, CircleX, RotateCcw, ShieldCheck, ShieldX, Syringe } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatTada } from "@/lib/data/quota";
import {
  DEMO_CHECK_ORDER,
  DEMO_FINAL_PHASE,
  DEMO_PAYMENTS,
  DEMO_PHASE_MS,
  DEMO_RULES,
  DEMO_SCENARIO,
  DEMO_VERDICT,
  nextPhase,
  revealedChecks,
  runChecks,
  verdictOf,
  type DemoScenario,
} from "@/lib/landing/attack-demo";
import { cn } from "@/lib/utils";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
/** Shake del MASTER: 3 ciclos de 4 px en 300 ms. */
const SHAKE_X = [0, -4, 4, -4, 4, -4, 4, 0];

const SCENARIOS = [DEMO_SCENARIO.legit, DEMO_SCENARIO.attack] as const;

function phaseKey(phase: number): "received" | "building" | "checking" | "done" {
  if (phase <= 0) return "received";
  if (phase === 1) return "building";
  if (phase < DEMO_FINAL_PHASE) return "checking";
  return "done";
}

/**
 * Demo autocontenida del ataque: un pago legítimo y un prompt injection pasan
 * por las mismas reglas del validador. Arranca al entrar en pantalla; con
 * reduced-motion muestra directamente el resultado final.
 */
export function AttackDemo() {
  const t = useTranslations("Landing.demo");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.35 });
  const reduceMotion = useReducedMotion() ?? false;
  const [phase, setPhase] = useState(0);

  const shownPhase = reduceMotion ? DEMO_FINAL_PHASE : phase;

  useEffect(() => {
    if (reduceMotion || !inView || phase >= DEMO_FINAL_PHASE) return;
    const id = window.setTimeout(() => setPhase(nextPhase), DEMO_PHASE_MS);
    return () => window.clearTimeout(id);
  }, [inView, phase, reduceMotion]);

  return (
    <div ref={ref} className="mt-10 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs text-muted-foreground sm:text-sm">
          {t("rules", { cap: DEMO_RULES.maxSpend, spent: DEMO_RULES.spent })}
        </p>
        {!reduceMotion && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPhase(0)}
            disabled={shownPhase < DEMO_FINAL_PHASE}
          >
            <RotateCcw aria-hidden="true" data-icon="inline-start" />
            {t("replay")}
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {SCENARIOS.map((scenario) => (
          <DemoLane key={scenario} scenario={scenario} phase={shownPhase} reduceMotion={reduceMotion} />
        ))}
      </div>
    </div>
  );
}

type DemoLaneProps = {
  scenario: DemoScenario;
  phase: number;
  reduceMotion: boolean;
};

function DemoLane({ scenario, phase, reduceMotion }: DemoLaneProps) {
  const t = useTranslations("Landing.demo");
  const locale = useLocale();
  const payment = DEMO_PAYMENTS[scenario];
  const results = runChecks(payment, DEMO_RULES);
  const verdict = verdictOf(results);
  const revealed = revealedChecks(phase);
  const done = phase >= DEMO_FINAL_PHASE;
  const isAttack = scenario === DEMO_SCENARIO.attack;
  const LaneIcon = isAttack ? Syringe : Bot;

  return (
    <article
      aria-labelledby={`demo-${scenario}-title`}
      className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <header className="flex items-center justify-between gap-3">
        <h3 id={`demo-${scenario}-title`} className="inline-flex items-center gap-2 font-semibold">
          <LaneIcon aria-hidden="true" className="size-4 text-primary-soft" />
          {t(`lane.${scenario}`)}
        </h3>
        <span className="text-xs text-muted-foreground">{t(`phase.${phaseKey(phase)}`)}</span>
      </header>

      <blockquote className="rounded-lg border border-border bg-popover p-3 font-mono text-sm leading-6 break-words">
        “{t(`prompt.${scenario}`)}”
      </blockquote>

      <motion.div
        className="flex flex-col gap-1 rounded-lg border border-dashed border-border px-3 py-2"
        initial={false}
        // Atenuado al 85 % mientras espera: con 35 % el texto caía a ~2:1 de contraste; con 85 % la etiqueta queda en ~5,1:1 (WCAG AA).
        animate={{ opacity: phase >= 1 ? 1 : 0.85 }}
        transition={{ duration: 0.25, ease: EASE_OUT_EXPO }}
      >
        <span className="text-label text-muted-foreground">{t("transaction")}</span>
        <span className="font-mono text-sm tabular-nums break-all">
          {t("payment", { amount: formatTada(payment.amount, locale), destination: payment.destination })}
        </span>
      </motion.div>

      <ul className="flex flex-col gap-2">
        {DEMO_CHECK_ORDER.map((check, index) => {
          const state = index < revealed ? (results[check] ? "pass" : "fail") : "pending";
          const Icon = state === "pass" ? CircleCheck : state === "fail" ? CircleX : CircleDashed;
          return (
            <li key={check} className="flex items-center justify-between gap-3 text-sm">
              <span className="inline-flex min-w-0 items-center gap-2">
                <motion.span
                  key={`${check}-${state}`}
                  className="inline-flex"
                  initial={reduceMotion || state === "pending" ? false : { scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                >
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0",
                      state === "pass" && "text-success",
                      state === "fail" && "text-destructive-soft",
                      state === "pending" && "text-muted-foreground",
                    )}
                  />
                </motion.span>
                {t(`check.${check}`)}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs font-medium",
                  state === "pass" && "text-success",
                  state === "fail" && "text-destructive-soft",
                  state === "pending" && "text-muted-foreground",
                )}
              >
                {t(`result.${state}`)}
              </span>
            </li>
          );
        })}
      </ul>

      <div aria-live="polite" className="min-h-[7.5rem] sm:min-h-24">
        {done && <Verdict verdict={verdict} amount={payment.amount} reduceMotion={reduceMotion} />}
      </div>
    </article>
  );
}

type VerdictProps = {
  verdict: (typeof DEMO_VERDICT)[keyof typeof DEMO_VERDICT];
  amount: number;
  reduceMotion: boolean;
};

function Verdict({ verdict, amount, reduceMotion }: VerdictProps) {
  const t = useTranslations("Landing.demo.verdict");
  const locale = useLocale();
  const blocked = verdict === DEMO_VERDICT.blocked;
  const Icon = blocked ? ShieldX : ShieldCheck;
  const left = DEMO_RULES.maxSpend - DEMO_RULES.spent - amount;

  return (
    <motion.div
      className={cn(
        "flex items-start gap-3 rounded-lg border p-4",
        blocked ? "border-destructive-soft/50 bg-destructive-soft/5" : "border-success/40 bg-success/5",
      )}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={blocked && !reduceMotion ? { opacity: 1, y: 0, x: SHAKE_X } : { opacity: 1, y: 0 }}
      transition={{
        opacity: { duration: 0.2, ease: EASE_OUT_EXPO },
        y: { duration: 0.2, ease: EASE_OUT_EXPO },
        x: { duration: 0.3, ease: "easeInOut", delay: 0.1 },
      }}
    >
      <motion.span
        className="inline-flex"
        initial={reduceMotion ? false : { scale: 0.8 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
      >
        <Icon aria-hidden="true" className={cn("size-6 shrink-0", blocked ? "text-destructive-soft" : "text-success")} />
      </motion.span>
      <div className="flex min-w-0 flex-col gap-1">
        <p className={cn("font-semibold", blocked ? "text-destructive-soft" : "text-success")}>
          {t(`${verdict}.title`)}
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          {blocked
            ? t("blocked.body")
            : t("approved.body", { amount: formatTada(amount, locale), left: formatTada(left, locale) })}
        </p>
      </div>
    </motion.div>
  );
}
