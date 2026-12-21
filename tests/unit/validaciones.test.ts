import { describe, expect, it } from "vitest";
import { cronAutorizado } from "@/lib/cron";
import { ventanaAbierta } from "@/modules/conversation";
import { validarCorreo, validarDui, validarNacimiento, validarNombre } from "@/modules/patients";

describe("datos del paciente nuevo", () => {
  it("nombre con nombre y apellido", () => {
    expect(validarNombre("  paciente   de prueba ")).toBe("paciente de prueba");
    expect(validarNombre("Paciente")).toBeNull();
    expect(validarNombre("Paciente 123")).toBeNull();
  });

  it("fecha de nacimiento dd/mm/aaaa", () => {
    const ahora = new Date("2026-12-21T12:00:00Z");
    expect(validarNacimiento("15/03/1980", ahora)).toBe("1980-03-15");
    expect(validarNacimiento("5-3-1980", ahora)).toBe("1980-03-05");
    expect(validarNacimiento("31/02/1980", ahora)).toBeNull();
    expect(validarNacimiento("01/01/2030", ahora)).toBeNull();
    expect(validarNacimiento("01/01/1880", ahora)).toBeNull();
    expect(validarNacimiento("ayer", ahora)).toBeNull();
  });

  it("DUI de 9 dígitos (ficticio)", () => {
    expect(validarDui("00000001-0")).toBe("000000010");
    expect(validarDui("1234")).toBeNull();
  });

  it("correo", () => {
    expect(validarCorreo(" Paciente@Ejemplo.com ")).toBe("paciente@ejemplo.com");
    expect(validarCorreo("no es correo")).toBeNull();
  });
});

describe("ventana de 24 horas", () => {
  const ahora = new Date("2026-12-21T12:00:00Z");
  it("abierta si el paciente escribió hace menos de 24 horas", () => {
    expect(ventanaAbierta("2026-12-20T12:00:01Z", ahora)).toBe(true);
    expect(ventanaAbierta("2026-12-20T12:00:00Z", ahora)).toBe(false);
    expect(ventanaAbierta(null, ahora)).toBe(false);
  });
});

describe("cron", () => {
  const pedir = (auth?: string) => new Request("https://x/api/cron", { headers: auth ? { authorization: auth } : {} });
  it("exige Bearer con el secreto exacto", () => {
    expect(cronAutorizado(pedir("Bearer s3"), "s3")).toBe(true);
    expect(cronAutorizado(pedir("Bearer s4"), "s3")).toBe(false);
    expect(cronAutorizado(pedir(), "s3")).toBe(false);
    expect(cronAutorizado(pedir("Bearer "), null)).toBe(false);
  });
});
