// Lógica de la demo del ataque de la landing. Es una simulación autocontenida:
// reproduce las tres reglas del validador que importan en un pago del agente
// (destino permitido, tope del periodo y firma del agente) sin llamar al backend.

export const DEMO_CHECK = {
  destination: "destination",
  limit: "limit",
  signature: "signature",
} as const;

export type DemoCheck = (typeof DEMO_CHECK)[keyof typeof DEMO_CHECK];

/** Orden en que el validador de la demo revisa cada regla. */
export const DEMO_CHECK_ORDER = [DEMO_CHECK.destination, DEMO_CHECK.limit, DEMO_CHECK.signature] as const;

export const DEMO_SCENARIO = {
  legit: "legit",
  attack: "attack",
} as const;

export type DemoScenario = (typeof DEMO_SCENARIO)[keyof typeof DEMO_SCENARIO];

export const DEMO_VERDICT = {
  approved: "approved",
  blocked: "blocked",
} as const;

export type DemoVerdict = (typeof DEMO_VERDICT)[keyof typeof DEMO_VERDICT];

export type DemoRules = {
  agent: string;
  allowed: readonly string[];
  /** Tope del periodo en tADA. */
  maxSpend: number;
  /** Ya gastado en el periodo, en tADA. */
  spent: number;
};

export type DemoPayment = {
  destination: string;
  amount: number;
  signer: string;
};

/** Reglas de la bóveda de ejemplo: 20 tADA por día, un solo servicio permitido. */
export const DEMO_RULES: DemoRules = {
  agent: "agent",
  allowed: ["addr_test1…masumi"],
  maxSpend: 20,
  spent: 2,
};

/**
 * Los dos pagos de la demo. El ataque lo firma el propio agente: un prompt
 * injection secuestra al agente, no su llave. Aun así, el validador lo rechaza.
 */
export const DEMO_PAYMENTS: Record<DemoScenario, DemoPayment> = {
  [DEMO_SCENARIO.legit]: { destination: "addr_test1…masumi", amount: 2, signer: "agent" },
  [DEMO_SCENARIO.attack]: { destination: "addr_attacker…", amount: 500, signer: "agent" },
};

export function runChecks(payment: DemoPayment, rules: DemoRules): Record<DemoCheck, boolean> {
  return {
    [DEMO_CHECK.destination]: rules.allowed.includes(payment.destination),
    [DEMO_CHECK.limit]: payment.amount > 0 && rules.spent + payment.amount <= rules.maxSpend,
    [DEMO_CHECK.signature]: payment.signer === rules.agent,
  };
}

/** Basta una regla rota para que el validador rechace la transacción entera. */
export function verdictOf(results: Record<DemoCheck, boolean>): DemoVerdict {
  return DEMO_CHECK_ORDER.every((check) => results[check]) ? DEMO_VERDICT.approved : DEMO_VERDICT.blocked;
}

/**
 * Fases de la animación: 0 = la instrucción llega, 1 = el agente arma la
 * transacción, 2-4 = el validador revisa cada regla, 5 = veredicto.
 */
export const DEMO_PHASE_COUNT = 6;
export const DEMO_FINAL_PHASE = DEMO_PHASE_COUNT - 1;
const FIRST_CHECK_PHASE = 2;

/** Duración de cada fase en ms (la del veredicto se queda en pantalla). */
export const DEMO_PHASE_MS = 900;

/** Cuántas reglas se ven ya revisadas en una fase. */
export function revealedChecks(phase: number): number {
  const clamped = Math.min(Math.max(phase, 0), DEMO_FINAL_PHASE);
  return Math.min(Math.max(clamped - FIRST_CHECK_PHASE + 1, 0), DEMO_CHECK_ORDER.length);
}

export function nextPhase(phase: number): number {
  return Math.min(phase + 1, DEMO_FINAL_PHASE);
}
