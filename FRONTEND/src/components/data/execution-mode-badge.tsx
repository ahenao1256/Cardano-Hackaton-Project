"use client";

import { CircleDashed, FlaskConical, Radio, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { EXECUTION_MODE, type ExecutionMode } from "@/lib/data/execution-mode";
import { useExecutionMode } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

const MODE_STYLE: Record<ExecutionMode, { icon: LucideIcon; className: string }> = {
  [EXECUTION_MODE.live]: {
    icon: Radio,
    className: "border-success/40 bg-success/10 text-success",
  },
  [EXECUTION_MODE.simulation]: {
    icon: FlaskConical,
    className: "text-muted-foreground",
  },
  [EXECUTION_MODE.unknown]: {
    icon: CircleDashed,
    className: "text-muted-foreground",
  },
};

// Etiqueta honesta del origen: "en vivo" solo si el backend paga de verdad en preprod.
export function ExecutionModeBadge() {
  const t = useTranslations("Dashboard.mode");
  const mode = useExecutionMode();
  const { icon: Icon, className } = MODE_STYLE[mode];

  return (
    <Badge variant="outline" className={cn("h-6 gap-1.5 px-2.5", className)}>
      <Icon aria-hidden="true" />
      {t(mode)}
    </Badge>
  );
}

const HINT_KEY = {
  [EXECUTION_MODE.live]: "liveHint",
  [EXECUTION_MODE.simulation]: "simulationHint",
  [EXECUTION_MODE.unknown]: "unknownHint",
} as const satisfies Record<ExecutionMode, string>;

export function ExecutionModeHint() {
  const t = useTranslations("Dashboard.mode");
  const mode = useExecutionMode();

  return <p className="text-xs text-muted-foreground">{t(HINT_KEY[mode])}</p>;
}
