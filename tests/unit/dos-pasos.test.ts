import { describe, expect, it } from "vitest";
import { faltaSegundoPaso } from "@/lib/auth/dos-pasos";

describe("segundo paso del login", () => {
  it("fuera de local siempre se exige, aunque la cuenta no lo haya configurado", () => {
    expect(faltaSegundoPaso({ local: false, actual: "aal1", siguiente: "aal1" })).toBe(true);
    expect(faltaSegundoPaso({ local: false, actual: null, siguiente: null })).toBe(true);
    expect(faltaSegundoPaso({ local: false, actual: "aal2", siguiente: "aal2" })).toBe(false);
  });
  it("en local solo se pide a quien ya lo configuró", () => {
    expect(faltaSegundoPaso({ local: true, actual: "aal1", siguiente: "aal1" })).toBe(false);
    expect(faltaSegundoPaso({ local: true, actual: "aal1", siguiente: "aal2" })).toBe(true);
  });
});
