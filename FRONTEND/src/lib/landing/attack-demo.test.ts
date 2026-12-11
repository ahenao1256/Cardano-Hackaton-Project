import { describe, expect, it } from "vitest";
import {
  DEMO_CHECK,
  DEMO_FINAL_PHASE,
  DEMO_PAYMENTS,
  DEMO_RULES,
  DEMO_SCENARIO,
  DEMO_VERDICT,
  nextPhase,
  revealedChecks,
  runChecks,
  verdictOf,
} from "./attack-demo";

describe("runChecks", () => {
  it("aprueba el pago legítimo: destino permitido, dentro del tope y firmado por el agente", () => {
    const results = runChecks(DEMO_PAYMENTS[DEMO_SCENARIO.legit], DEMO_RULES);
    expect(results).toEqual({
      [DEMO_CHECK.destination]: true,
      [DEMO_CHECK.limit]: true,
      [DEMO_CHECK.signature]: true,
    });
    expect(verdictOf(results)).toBe(DEMO_VERDICT.approved);
  });

  it("bloquea el prompt injection aunque lo firme el propio agente", () => {
    const results = runChecks(DEMO_PAYMENTS[DEMO_SCENARIO.attack], DEMO_RULES);
    expect(results[DEMO_CHECK.destination]).toBe(false);
    expect(results[DEMO_CHECK.limit]).toBe(false);
    expect(results[DEMO_CHECK.signature]).toBe(true);
    expect(verdictOf(results)).toBe(DEMO_VERDICT.blocked);
  });

  it("bloquea si una sola regla falla", () => {
    const overCap = { ...DEMO_PAYMENTS[DEMO_SCENARIO.legit], amount: 19 };
    expect(verdictOf(runChecks(overCap, DEMO_RULES))).toBe(DEMO_VERDICT.blocked);

    const foreignSigner = { ...DEMO_PAYMENTS[DEMO_SCENARIO.legit], signer: "someone" };
    expect(verdictOf(runChecks(foreignSigner, DEMO_RULES))).toBe(DEMO_VERDICT.blocked);
  });

  it("acepta gastar justo lo que queda del tope y rechaza montos no positivos", () => {
    const exact = { ...DEMO_PAYMENTS[DEMO_SCENARIO.legit], amount: 18 };
    expect(runChecks(exact, DEMO_RULES)[DEMO_CHECK.limit]).toBe(true);

    const zero = { ...DEMO_PAYMENTS[DEMO_SCENARIO.legit], amount: 0 };
    expect(runChecks(zero, DEMO_RULES)[DEMO_CHECK.limit]).toBe(false);
  });
});

describe("fases de la animación", () => {
  it("revela las reglas de una en una desde la fase 2", () => {
    expect([0, 1, 2, 3, 4, 5].map(revealedChecks)).toEqual([0, 0, 1, 2, 3, 3]);
  });

  it("acota las fases fuera de rango", () => {
    expect(revealedChecks(-3)).toBe(0);
    expect(revealedChecks(99)).toBe(3);
    expect(nextPhase(DEMO_FINAL_PHASE)).toBe(DEMO_FINAL_PHASE);
    expect(nextPhase(0)).toBe(1);
  });
});
