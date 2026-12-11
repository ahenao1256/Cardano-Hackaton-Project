"use client";

import {
  ArrowLeft,
  CircleAlert,
  Info,
  Loader2,
  PenLine,
  Plus,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "@/i18n/navigation";
import { useVaultActions, type ChainErrorCode, type CreateVaultParams } from "@/lib/chain";
import { displayDestination } from "@/lib/data/display";
import { formatTada } from "@/lib/data/quota";
import { cn } from "@/lib/utils";
import { chainErrorCode, shortenTokenName } from "@/lib/vault-actions/chain-errors";
import {
  COLLATERAL_ADA,
  DEFAULT_MAX_FEE_ADA,
  DEMO_SERVICE_ADDRESS,
  MAX_DESTINATIONS,
  MIN_DEPOSIT_ADA,
  PERIOD_UNIT,
  validateCreateVault,
  type FormErrorCode,
  type FormErrors,
  type FormField,
  type PeriodUnit,
} from "@/lib/vault-actions/form";
import { shortenAddress } from "@/lib/wallet";
import { AmountInput, inputClassName } from "./amount-input";
import { ConnectWalletCta } from "./connect-wallet-cta";
import { usePeriodText } from "./period-text";
import { ChainErrorAlert, useTxToasts } from "./tx-feedback";
import { useAgentWallet } from "./use-agent-wallet";
import { useValidationText } from "./validation-text";
import { WALLET_GATE, useWalletGate } from "./wallet-gate";

const STEP = { edit: "edit", review: "review" } as const;
type Step = (typeof STEP)[keyof typeof STEP];

type DestinationRow = { id: number; value: string };

const FIELD_ORDER: FormField[] = ["agentKeyHash", "destinations", "maxSpend", "maxFee", "deposit"];

export function CreateVaultForm() {
  const t = useTranslations("vaultActions");
  const router = useRouter();
  const gate = useWalletGate();
  const agent = useAgentWallet();
  const { createVault } = useVaultActions();
  const toasts = useTxToasts();
  const ids = useId();
  const nextRowId = useRef(1);
  const reviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);

  // null = usar el key hash que entrega el backend; así se autocompleta sin efectos.
  const [agentInput, setAgentInput] = useState<string | null>(null);
  const [rows, setRows] = useState<DestinationRow[]>([{ id: 0, value: "" }]);
  const [maxSpend, setMaxSpend] = useState("");
  const [periodUnit, setPeriodUnit] = useState<PeriodUnit>(PERIOD_UNIT.day);
  const [maxFee, setMaxFee] = useState(String(DEFAULT_MAX_FEE_ADA));
  const [deposit, setDeposit] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [step, setStep] = useState<Step>(STEP.edit);
  const [params, setParams] = useState<CreateVaultParams | null>(null);
  const [pending, setPending] = useState(false);
  const [chainError, setChainError] = useState<ChainErrorCode | null>(null);

  const agentKeyHash = agentInput ?? agent.data?.pubKeyHash ?? "";
  const fieldId = (field: FormField) => `${ids}-${field.replace(".", "-")}`;

  // Al cambiar de paso, el foco va al título del paso nuevo (lectores de pantalla y teclado).
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    (step === STEP.review ? reviewHeadingRef : formHeadingRef).current?.focus();
  }, [step]);

  function clearError(field: FormField) {
    setErrors((current) => {
      if (current[field] === undefined && (!field.startsWith("destinations") || current.destinations === undefined)) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      if (field.startsWith("destinations")) delete next.destinations;
      return next;
    });
  }

  function review() {
    const result = validateCreateVault({
      agentKeyHash,
      destinations: rows.map((row) => row.value),
      maxSpend,
      periodUnit,
      maxFee,
      deposit,
    });
    if (!result.ok) {
      setErrors(result.errors);
      // El foco va al primer campo con error, en el orden visual del formulario.
      const invalid = Object.keys(result.errors) as FormField[];
      const first = FIELD_ORDER.flatMap((base) =>
        invalid.filter((field) => field === base || field.startsWith(`${base}.`)).sort(),
      )[0];
      if (first) {
        const target: FormField = first === "destinations" ? `destinations.${rows.length - 1}` : first;
        document.getElementById(fieldId(target))?.focus();
      }
      return;
    }
    setErrors({});
    setParams(result.params);
    setChainError(null);
    setStep(STEP.review);
  }

  async function sign() {
    if (params === null || pending || gate !== WALLET_GATE.ready) return;
    setPending(true);
    setChainError(null);
    try {
      const result = await createVault(params);
      toasts.success(t("create.toastSuccess"), result, t("create.toastToken", { token: shortenTokenName(result.tokenName) }));
      router.push("/app");
    } catch (caught) {
      setChainError(chainErrorCode(caught));
      setPending(false);
    }
  }

  function addRow(value = "") {
    if (rows.length >= MAX_DESTINATIONS) return;
    const id = nextRowId.current++;
    // Si la única fila está vacía, el atajo del servicio demo la ocupa en vez de agregar otra.
    setRows((current) => {
      const [only] = current;
      return value !== "" && current.length === 1 && only !== undefined && only.value.trim() === ""
        ? [{ id: only.id, value }]
        : [...current, { id, value }];
    });
    clearError("destinations");
  }

  const demoAdded = rows.some((row) => row.value.trim() === DEMO_SERVICE_ADDRESS);

  return (
    <div className="flex flex-col gap-6">
      <Stepper step={step} />

      {gate === WALLET_GATE.disconnected || gate === WALLET_GATE.wrongNetwork ? (
        <WalletNotice wrongNetwork={gate === WALLET_GATE.wrongNetwork} />
      ) : null}

      {step === STEP.edit ? (
        <form
          noValidate
          aria-labelledby={`${ids}-form-title`}
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
        >
          <h2 id={`${ids}-form-title`} ref={formHeadingRef} tabIndex={-1} className="sr-only focus:outline-none">
            {t("create.stepRules")}
          </h2>

          <Section legend={t("create.agentLegend")}>
            <AgentField
              id={fieldId("agentKeyHash")}
              value={agentKeyHash}
              error={errors.agentKeyHash}
              onChange={(value) => {
                setAgentInput(value);
                clearError("agentKeyHash");
              }}
              agent={agent}
              fromBackend={agentInput === null && agent.data !== undefined}
            />
          </Section>

          <Section legend={t("create.destinationsLegend")} hint={t("create.destinationsHint")}>
            <div className="flex flex-col gap-3">
              <ol className="flex flex-col gap-2">
                {rows.map((row, index) => {
                  const field = `destinations.${index}` as const;
                  const error = errors[field];
                  return (
                    <li key={row.id} className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <label htmlFor={fieldId(field)} className="sr-only">
                          {t("create.destinationLabel", { index: index + 1 })}
                        </label>
                        <input
                          id={fieldId(field)}
                          type="text"
                          spellCheck={false}
                          autoComplete="off"
                          value={row.value}
                          placeholder={t("create.destinationPlaceholder")}
                          onChange={(event) => {
                            const value = event.target.value;
                            setRows((current) => current.map((r) => (r.id === row.id ? { ...r, value } : r)));
                            clearError(field);
                          }}
                          aria-invalid={error || (errors.destinations && index === rows.length - 1) ? true : undefined}
                          aria-describedby={error ? `${fieldId(field)}-error` : undefined}
                          className={cn(inputClassName, "font-mono text-sm md:text-xs")}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={rows.length === 1}
                          aria-label={t("create.removeDestination", { index: index + 1 })}
                          onClick={() => {
                            setRows((current) => current.filter((r) => r.id !== row.id));
                            // Al quitar una fila cambian los índices: se limpian todos los errores de destinos.
                            setErrors((current) =>
                              Object.fromEntries(
                                Object.entries(current).filter(([key]) => !key.startsWith("destinations")),
                              ),
                            );
                          }}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                      {error ? <FieldError id={`${fieldId(field)}-error`} code={error} /> : null}
                    </li>
                  );
                })}
              </ol>
              {errors.destinations ? <FieldError id={`${fieldId("destinations")}-error`} code={errors.destinations} /> : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rows.length >= MAX_DESTINATIONS}
                  onClick={() => addRow()}
                >
                  <Plus aria-hidden="true" />
                  {t("create.addDestination")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={demoAdded || rows.length >= MAX_DESTINATIONS}
                  onClick={() => addRow(DEMO_SERVICE_ADDRESS)}
                >
                  <Sparkles aria-hidden="true" />
                  {demoAdded ? t("create.demoServiceAdded") : t("create.addDemoService")}
                </Button>
                <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
                  {t("create.destinationsCount", { count: rows.length, max: MAX_DESTINATIONS })}
                </span>
              </div>
            </div>
          </Section>

          <Section legend={t("create.budgetLegend")}>
            <div className="grid gap-5 sm:grid-cols-2">
              <AmountField
                id={fieldId("maxSpend")}
                label={t("create.maxSpendLabel")}
                hint={t("create.maxSpendHint")}
                value={maxSpend}
                error={errors.maxSpend}
                onChange={(value) => {
                  setMaxSpend(value);
                  clearError("maxSpend");
                }}
              />
              <PeriodField value={periodUnit} onChange={setPeriodUnit} />
              <AmountField
                id={fieldId("maxFee")}
                label={t("create.maxFeeLabel")}
                hint={t("create.maxFeeHint", { amount: DEFAULT_MAX_FEE_ADA })}
                value={maxFee}
                error={errors.maxFee}
                onChange={(value) => {
                  setMaxFee(value);
                  clearError("maxFee");
                  clearError("maxSpend");
                }}
                className="sm:col-span-2"
              />
            </div>
          </Section>

          <Section legend={t("create.depositLegend")}>
            <div className="flex flex-col gap-5">
              <AmountField
                id={fieldId("deposit")}
                label={t("create.depositLabel")}
                hint={t("create.depositHint", { min: MIN_DEPOSIT_ADA })}
                value={deposit}
                error={errors.deposit}
                onChange={(value) => {
                  setDeposit(value);
                  clearError("deposit");
                }}
                className="sm:max-w-[calc(50%-0.625rem)]"
              />
              <CollateralNotice />
            </div>
          </Section>

          <div className="flex justify-end">
            <Button type="submit" variant="iridescent" size="lg">
              <ShieldCheck aria-hidden="true" />
              {t("create.review")}
            </Button>
          </div>
        </form>
      ) : params !== null ? (
        <ReviewStep
          params={params}
          agentAddress={agentInput === null ? agent.data?.address : undefined}
          headingRef={reviewHeadingRef}
          headingId={`${ids}-review-title`}
          pending={pending}
          canSign={gate === WALLET_GATE.ready}
          chainError={chainError}
          onEdit={() => setStep(STEP.edit)}
          onSign={() => void sign()}
        />
      ) : null}
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const t = useTranslations("vaultActions.create");
  const steps = [
    { key: STEP.edit, label: t("stepRules") },
    { key: STEP.review, label: t("stepReview") },
  ];
  return (
    <ol aria-label={t("stepsLabel")} className="flex items-center gap-3 text-sm">
      {steps.map((item, index) => {
        const current = item.key === step;
        return (
          <li key={item.key} aria-current={current ? "step" : undefined} className="flex items-center gap-3">
            {index > 0 ? <span aria-hidden="true" className="h-px w-8 bg-border" /> : null}
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border font-mono text-xs tabular-nums",
                current ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground",
              )}
            >
              {index + 1}
            </span>
            <span className={current ? "font-medium text-foreground" : "text-muted-foreground"}>{item.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Section({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="rounded-xl [--card-spacing:--spacing(6)]">
      <fieldset className="flex min-w-0 flex-col gap-4 px-6">
        <legend className="contents">
          <span className="text-base leading-6 font-semibold">{legend}</span>
        </legend>
        {hint ? <p className="-mt-2 text-sm text-muted-foreground">{hint}</p> : null}
        {children}
      </fieldset>
    </Card>
  );
}

function FieldError({ id, code }: { id: string; code: FormErrorCode }) {
  const validationText = useValidationText();
  return (
    <p id={id} className="flex items-start gap-1.5 text-xs text-foreground">
      <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0 text-destructive-soft" />
      {validationText(code)}
    </p>
  );
}

type AmountFieldProps = {
  id: string;
  label: string;
  hint: string;
  value: string;
  error: FormErrorCode | undefined;
  onChange: (value: string) => void;
  className?: string;
};

function AmountField({ id, label, hint, value, error, onChange, className }: AmountFieldProps) {
  const t = useTranslations("vaultActions");
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <AmountInput
        id={id}
        value={value}
        onChange={onChange}
        unit={t("unit")}
        invalid={error !== undefined}
        describedBy={error ? `${hintId} ${errorId}` : hintId}
      />
      {error ? <FieldError id={errorId} code={error} /> : null}
      <p id={hintId} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

function PeriodField({ value, onChange }: { value: PeriodUnit; onChange: (unit: PeriodUnit) => void }) {
  const t = useTranslations("vaultActions");
  const hintId = useId();
  const labelId = useId();
  const units = Object.values(PERIOD_UNIT);
  return (
    <div className="flex flex-col gap-2">
      <span id={labelId} className="text-sm font-medium">
        {t("create.periodLabel")}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={hintId}
        className="grid h-11 grid-cols-3 gap-1 rounded-lg border border-border bg-input p-1 md:h-10"
      >
        {units.map((unit) => {
          const checked = unit === value;
          return (
            <button
              key={unit}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(unit)}
              onKeyDown={(event) => {
                const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
                if (step === 0) return;
                event.preventDefault();
                const next = units[(units.indexOf(unit) + step + units.length) % units.length] ?? unit;
                onChange(next);
                const group = event.currentTarget.parentElement;
                group?.querySelector<HTMLButtonElement>(`[data-unit="${next}"]`)?.focus();
              }}
              data-unit={unit}
              className={cn(
                "rounded-md text-sm transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                checked ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {t("create.periodOption", { period: t(`period.${unit}`) })}
            </button>
          );
        })}
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {t("create.periodHint")}
      </p>
    </div>
  );
}

type AgentFieldProps = {
  id: string;
  value: string;
  error: FormErrorCode | undefined;
  onChange: (value: string) => void;
  agent: ReturnType<typeof useAgentWallet>;
  fromBackend: boolean;
};

function AgentField({ id, value, error, onChange, agent, fromBackend }: AgentFieldProps) {
  const t = useTranslations("vaultActions.create");
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {t("agentLabel")}
        </label>
        {fromBackend ? (
          <Badge variant="outline" className="h-5 text-primary-soft">
            {t("agentFromBackend")}
          </Badge>
        ) : null}
      </div>
      {agent.isPending && value === "" ? (
        <div role="status" className="flex flex-col gap-1">
          <Skeleton className="h-11 w-full md:h-10" />
          <span className="sr-only">{t("agentLoading")}</span>
        </div>
      ) : (
        <input
          id={id}
          type="text"
          spellCheck={false}
          autoComplete="off"
          value={value}
          placeholder={t("agentPlaceholder")}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          className={cn(inputClassName, "font-mono text-sm md:text-xs")}
        />
      )}
      {error ? <FieldError id={errorId} code={error} /> : null}
      <p id={hintId} className="text-xs text-muted-foreground">
        {t("agentHint")}
      </p>
      {agent.data && fromBackend ? (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{t("agentAddress")}:</span>
          <span className="font-mono text-foreground" title={agent.data.address}>
            {shortenAddress(agent.data.address)}
          </span>
        </p>
      ) : null}
      {agent.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CircleAlert aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
            {t("agentError")}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={() => void agent.refetch()} disabled={agent.isFetching}>
            <RotateCw aria-hidden="true" />
            {t("agentRetry")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function CollateralNotice() {
  const t = useTranslations("vaultActions.create");
  return (
    <div className="flex items-start gap-3 rounded-lg border border-primary-soft/30 bg-primary/10 px-4 py-3 text-sm">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-soft" />
      <p>
        <span className="font-medium">{t("collateralTitle")}.</span>{" "}
        <span className="text-muted-foreground">{t("collateralBody", { amount: COLLATERAL_ADA })}</span>
      </p>
    </div>
  );
}

function WalletNotice({ wrongNetwork }: { wrongNetwork: boolean }) {
  const t = useTranslations("vaultActions.create");
  return (
    <Card className="rounded-xl [--card-spacing:--spacing(5)]">
      <div className="flex flex-col gap-4 px-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Wallet aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", wrongNetwork ? "text-warning" : "text-primary-soft")} />
          <div className="flex flex-col gap-1">
            <p className="font-medium">{t("noWalletTitle")}</p>
            <p className="text-sm text-muted-foreground">{wrongNetwork ? t("wrongNetwork") : t("noWalletBody")}</p>
          </div>
        </div>
        {wrongNetwork ? null : <ConnectWalletCta />}
      </div>
    </Card>
  );
}

type ReviewStepProps = {
  params: CreateVaultParams;
  agentAddress: string | undefined;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  headingId: string;
  pending: boolean;
  canSign: boolean;
  chainError: ChainErrorCode | null;
  onEdit: () => void;
  onSign: () => void;
};

function ReviewStep({ params, agentAddress, headingRef, headingId, pending, canSign, chainError, onEdit, onSign }: ReviewStepProps) {
  const t = useTranslations("vaultActions");
  const locale = useLocale();
  const periodText = usePeriodText();
  const tada = (amount: number) => formatTada(amount, locale);

  return (
    <Card className="border-iridescent gap-6 rounded-xl shadow-vault ring-0 [--card-spacing:--spacing(6)]" aria-labelledby={headingId}>
      <CardHeader className="gap-1">
        <CardTitle>
          <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-lg leading-7 font-semibold focus:outline-none">
            {t("create.summaryTitle")}
          </h2>
        </CardTitle>
        <CardDescription className="text-muted-foreground">{t("create.summaryDescription")}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <SummaryItem label={t("create.summaryAgent")} className="sm:col-span-2">
            <span className="font-mono text-sm break-all">{params.agentKeyHash}</span>
            {agentAddress ? (
              <span className="font-mono text-xs text-muted-foreground" title={agentAddress}>
                {shortenAddress(agentAddress)}
              </span>
            ) : null}
          </SummaryItem>
          <SummaryItem label={t("create.summaryDestinations")} className="sm:col-span-2">
            <ul className="flex flex-wrap gap-2">
              {params.allowedDestinations.map((destination) => (
                <li
                  key={destination}
                  title={destination}
                  className="max-w-full truncate rounded-md border border-border bg-popover/60 px-2 py-1 font-mono text-xs"
                >
                  {displayDestination(destination)}
                </li>
              ))}
            </ul>
          </SummaryItem>
          <SummaryItem label={t("create.summaryBudget")}>
            <span className="font-mono tabular-nums">
              {t("create.summaryBudgetValue", { amount: tada(params.maxSpend), period: periodText(params.periodMs) })}
            </span>
          </SummaryItem>
          <SummaryItem label={t("create.summaryMaxFee")}>
            <span className="font-mono tabular-nums">
              {tada(params.maxFee)} {t("unit")}
            </span>
          </SummaryItem>
          <SummaryItem label={t("create.summaryDeposit")}>
            <span className="font-mono tabular-nums">
              {tada(params.deposit)} {t("unit")}
            </span>
          </SummaryItem>
          <SummaryItem label={t("create.summaryTotal")}>
            <span className="font-mono font-semibold tabular-nums">
              {t("create.summaryTotalValue", { amount: tada(params.deposit) })}
            </span>
          </SummaryItem>
        </dl>

        <CollateralNotice />
        {pending ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            {t("pendingHint")}
          </p>
        ) : null}
        {chainError ? <ChainErrorAlert code={chainError} /> : null}
      </CardContent>

      <CardFooter className="flex flex-col-reverse gap-3 border-t bg-transparent sm:flex-row sm:justify-between">
        <Button type="button" variant="ghost" onClick={onEdit} disabled={pending}>
          <ArrowLeft aria-hidden="true" />
          {t("create.edit")}
        </Button>
        <Button type="button" onClick={onSign} disabled={pending || !canSign} aria-busy={pending}>
          {pending ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <PenLine aria-hidden="true" />
          )}
          {pending ? t("waitingWallet") : t("create.sign")}
        </Button>
      </CardFooter>
    </Card>
  );
}

function SummaryItem({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 flex-col gap-1">{children}</dd>
    </div>
  );
}
