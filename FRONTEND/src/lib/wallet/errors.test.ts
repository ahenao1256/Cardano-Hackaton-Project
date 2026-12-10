import { describe, expect, it } from "vitest";
import { classifyConnectError } from "./errors";

describe("classifyConnectError", () => {
  it("reconoce el rechazo del usuario (CIP-30 APIError code -3)", () => {
    // Mesh envuelve el error de la extensión con JSON.stringify.
    const meshWrapped = new Error(
      '[BrowserWallet] An error occurred during enable: {"code":-3,"info":"user declined"}.',
    );
    expect(classifyConnectError(meshWrapped)).toBe("rejected");
    expect(classifyConnectError({ code: -3, info: "Refused" })).toBe(
      "rejected",
    );
    expect(classifyConnectError(new Error("User rejected the request"))).toBe(
      "rejected",
    );
  });

  it("reconoce una extensión ausente o caída", () => {
    expect(
      classifyConnectError(
        new TypeError("Cannot read properties of undefined (reading 'enable')"),
      ),
    ).toBe("unavailable");
  });

  it("cualquier otra cosa es desconocida", () => {
    expect(classifyConnectError(new Error("boom"))).toBe("unknown");
    expect(classifyConnectError(undefined)).toBe("unknown");
    expect(classifyConnectError("x")).toBe("unknown");
  });
});
