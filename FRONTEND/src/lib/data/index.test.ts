import { describe, expect, it } from "vitest";
import { createDataSource } from "./index";

describe("createDataSource", () => {
  it("devuelve el adaptador del backend con 'backend'", () => {
    const source = createDataSource({ kind: "backend", backendUrl: "http://backend.test" });
    expect(typeof source.getVault).toBe("function");
  });

  it("acepta 'mock' como alias de 'backend' (.env viejos)", () => {
    const source = createDataSource({ kind: "mock", backendUrl: "http://backend.test" });
    expect(typeof source.getVault).toBe("function");
  });

  it("usa 'backend' cuando la variable está vacía", () => {
    expect(() => createDataSource({ kind: "", backendUrl: "http://backend.test" })).not.toThrow();
    expect(() => createDataSource({ kind: undefined, backendUrl: "http://backend.test" })).not.toThrow();
  });

  it("lanza un error claro con 'onchain' (Fase 2)", () => {
    expect(() => createDataSource({ kind: "onchain", backendUrl: "" })).toThrow(/onchain/);
  });

  it("lanza un error claro con un valor desconocido", () => {
    expect(() => createDataSource({ kind: "firebase", backendUrl: "" })).toThrow(/NEXT_PUBLIC_DATA_SOURCE/);
  });
});
