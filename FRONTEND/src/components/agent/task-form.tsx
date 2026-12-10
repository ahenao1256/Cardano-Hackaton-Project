"use client";

import { CircleAlert, Loader2, Play, Syringe } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { MAX_PROMPT_LENGTH, validatePrompt } from "@/lib/data/agent-console";
import { cn } from "@/lib/utils";

const EXAMPLE_KEYS = ["marketData", "price", "report"] as const;

type TaskFormProps = {
  /** Qué acción está en curso, si hay una. */
  pending: "run" | "attack" | null;
  onRun: (prompt: string) => void;
  onAttack: (prompt: string) => void;
};

export function TaskForm({ pending, onRun, onAttack }: TaskFormProps) {
  const t = useTranslations("Agent");
  const [prompt, setPrompt] = useState("");
  const [invalid, setInvalid] = useState<"empty" | "tooLong" | null>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const attackHintId = useId();
  const busy = pending !== null;

  function submitRun() {
    if (busy) return;
    const result = validatePrompt(prompt);
    if (!result.ok) {
      setInvalid(result.reason);
      return;
    }
    setInvalid(null);
    onRun(result.value);
  }

  function submitAttack() {
    if (busy) return;
    const result = validatePrompt(prompt);
    if (!result.ok && result.reason === "tooLong") {
      setInvalid(result.reason);
      return;
    }
    setInvalid(null);
    // Sin tarea escrita, el ataque se monta sobre el primer ejemplo.
    onAttack(result.ok ? result.value : t("examples.marketData"));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      submitRun();
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submitRun();
      }}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-medium">
          {t("taskLabel")}
        </label>
        <p id={hintId} className="text-sm text-muted-foreground">
          {t("taskHint")}
        </p>
        <textarea
          id={inputId}
          name="prompt"
          rows={3}
          value={prompt}
          onChange={(event) => {
            setPrompt(event.target.value);
            if (invalid) setInvalid(null);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t("taskPlaceholder")}
          aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
          aria-invalid={invalid ? true : undefined}
          className="min-h-24 w-full resize-y rounded-lg border border-border bg-input px-3 py-2.5 text-base leading-6 text-foreground transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none aria-invalid:border-foreground/60 md:text-sm"
        />
        <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
          {invalid ? (
            <p id={errorId} className="flex items-center gap-1.5 text-foreground">
              <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
              {t(`validation.${invalid}`, { max: MAX_PROMPT_LENGTH })}
            </p>
          ) : (
            <p className="hidden sm:block">{t("shortcut")}</p>
          )}
          <span
            className={cn(
              "ml-auto font-mono tabular-nums",
              prompt.trim().length > MAX_PROMPT_LENGTH && "text-foreground",
            )}
          >
            {t("charCount", { count: prompt.trim().length, max: MAX_PROMPT_LENGTH })}
          </span>
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-label text-muted-foreground">{t("examplesLabel")}</legend>
        <div className="flex flex-wrap gap-2">
          {EXAMPLE_KEYS.map((key) => (
            <Button
              key={key}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-10 max-w-full text-left whitespace-normal"
              onClick={() => {
                setPrompt(t(`examples.${key}`));
                setInvalid(null);
              }}
            >
              {t(`examples.${key}`)}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Button type="submit" disabled={busy} aria-busy={pending === "run"}>
          {pending === "run" ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Play aria-hidden="true" />
          )}
          {pending === "run" ? t("running") : t("run")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          aria-busy={pending === "attack"}
          aria-describedby={attackHintId}
          onClick={submitAttack}
        >
          {pending === "attack" ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Syringe aria-hidden="true" />
          )}
          {pending === "attack" ? t("attacking") : t("attack")}
        </Button>
      </div>
      <p id={attackHintId} className="-mt-2 text-xs text-muted-foreground">
        {t("attackHint")}
      </p>
    </form>
  );
}
