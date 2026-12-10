import { describe, expect, it } from "vitest";
import { QUOTA_LEVEL, formatTada, getQuota } from "./quota";

describe("getQuota", () => {
  it("es normal por debajo del 80 %", () => {
    expect(getQuota(15, 50)).toEqual({ percent: 30, level: QUOTA_LEVEL.normal });
  });

  it("pasa a warning justo en el 80 %", () => {
    expect(getQuota(40, 50).level).toBe(QUOTA_LEVEL.warning);
  });

  it("pasa a exhausted al 100 %", () => {
    expect(getQuota(50, 50)).toEqual({ percent: 100, level: QUOTA_LEVEL.exhausted });
  });

  it("limita el porcentaje a 100 si el gasto supera el tope", () => {
    expect(getQuota(60, 50).percent).toBe(100);
  });

  it("con tope 0 no divide por cero y queda agotado", () => {
    expect(getQuota(0, 0)).toEqual({ percent: 100, level: QUOTA_LEVEL.exhausted });
  });
});

describe("formatTada", () => {
  it("formatea en inglés con 2 decimales", () => {
    expect(formatTada(1234.5, "en")).toBe("1,234.50");
  });

  it("formatea en español con su separador decimal", () => {
    expect(formatTada(1234.5, "es")).toMatch(/^1\.?234,50$/);
  });

  it("no corta decimales significativos hasta 6", () => {
    expect(formatTada(0.123456, "en")).toBe("0.123456");
  });
});
