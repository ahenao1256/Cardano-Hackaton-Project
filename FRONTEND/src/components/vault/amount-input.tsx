"use client";

import { cn } from "@/lib/utils";

type AmountInputProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  unit: string;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
};

// Campo de monto en tADA: texto con teclado decimal (acepta coma o punto) y la unidad al lado.
export function AmountInput({ id, value, onChange, unit, invalid, disabled, describedBy, autoFocus }: AmountInputProps) {
  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className={cn(inputClassName, "pr-16 font-mono tabular-nums")}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
      >
        {unit}
      </span>
    </div>
  );
}

/** Estilo de los campos de texto, igual al de la consola del agente. */
export const inputClassName =
  "h-11 w-full rounded-lg border border-border bg-input px-3 text-base text-foreground transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive-soft/70 md:h-10 md:text-sm";
