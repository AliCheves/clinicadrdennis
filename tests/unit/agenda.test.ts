import { describe, expect, it } from "vitest";
import { diasConHorasLibres, franjasDelDia, hora, instanteLocal, puedeCambiar, type ReglaDisponible } from "@/modules/agenda";

// Horario del doctor (respuestas del cuestionario), en hora de El Salvador (UTC−6).
const REGLAS: ReglaDisponible[] = [
  { weekday: 1, start_time: "13:00:00", end_time: "17:30:00", slot_step_min: 30, slot_capacity: 1, valid_from: "2026-01-01", valid_to: null },
  { weekday: 3, start_time: "15:00:00", end_time: "17:30:00", slot_step_min: 30, slot_capacity: 1, valid_from: "2026-01-01", valid_to: null },
  { weekday: 4, start_time: "15:00:00", end_time: "17:30:00", slot_step_min: 30, slot_capacity: 1, valid_from: "2026-01-01", valid_to: null },
  { weekday: 5, start_time: "13:00:00", end_time: "17:30:00", slot_step_min: 30, slot_capacity: 1, valid_from: "2026-01-01", valid_to: null },
  { weekday: 6, start_time: "08:00:00", end_time: "11:30:00", slot_step_min: 30, slot_capacity: 1, valid_from: "2026-01-01", valid_to: null },
];

// Domingo 20 de diciembre de 2026, 9:00 hora local.
const DOMINGO = new Date("2026-12-20T15:00:00Z");
const LUNES = new Date("2026-12-21T18:00:00Z");

describe("franjas del horario", () => {
  it("el lunes tiene 9 franjas de 30 minutos, de 1:00 a 5:00 p.m.", () => {
    const franjas = franjasDelDia(REGLAS, LUNES, 30);
    expect(franjas).toHaveLength(9);
    expect(franjas[0].inicio.toISOString()).toBe("2026-12-21T19:00:00.000Z");
    expect(franjas.at(-1)!.inicio.toISOString()).toBe("2026-12-21T23:00:00.000Z");
  });

  it("el martes no hay consulta", () => {
    expect(franjasDelDia(REGLAS, new Date("2026-12-22T18:00:00Z"), 30)).toEqual([]);
  });

  it("la semana da 35 franjas nominales (ADR-0016)", () => {
    const total = [0, 1, 2, 3, 4, 5, 6].reduce(
      (n, i) => n + franjasDelDia(REGLAS, new Date(DOMINGO.getTime() + i * 86_400_000), 30).length,
      0,
    );
    expect(total).toBe(35);
  });
});

describe("horas libres para el bot", () => {
  it("solo días con consulta, dentro de 14 días", () => {
    const dias = diasConHorasLibres({ reglas: REGLAS, ocupado: [], duracionMin: 30, ahora: DOMINGO });
    expect(dias.map((d) => d.clave)).not.toContain("2026-12-27"); // domingo
    const ultimo = dias.at(-1)!.horas.at(-1)!.inicio.getTime();
    expect(ultimo - DOMINGO.getTime()).toBeLessThanOrEqual(14 * 86_400_000);
    expect(dias[0].clave).toBe("2026-12-21");
    expect(dias.map((d) => d.clave)).not.toContain("2026-12-22");
  });

  it("quita las horas ocupadas por cualquier traslape", () => {
    const ocupado = [
      { inicio: instanteLocal(LUNES, "13:00"), fin: instanteLocal(LUNES, "13:30") },
      { inicio: instanteLocal(LUNES, "14:15"), fin: instanteLocal(LUNES, "14:45") }, // traslapa 14:00 y 14:30
    ];
    const lunes = diasConHorasLibres({ reglas: REGLAS, ocupado, duracionMin: 30, ahora: DOMINGO })[0];
    expect(lunes.horas.map((h) => hora(h.inicio))).toEqual([
      "1:30 p.m.",
      "3:00 p.m.",
      "3:30 p.m.",
      "4:00 p.m.",
      "4:30 p.m.",
      "5:00 p.m.",
    ]);
  });

  it("respeta la anticipación mínima de 2 horas el mismo día", () => {
    const ahora = new Date("2026-12-21T20:10:00Z"); // lunes 2:10 p. m.
    const lunes = diasConHorasLibres({ reglas: REGLAS, ocupado: [], duracionMin: 30, ahora })[0];
    expect(hora(lunes.horas[0].inicio)).toBe("4:30 p.m.");
  });

  it("agrega horas de una excepción 'extra'", () => {
    const martes = new Date("2026-12-22T18:00:00Z");
    const extras = [{ inicio: instanteLocal(martes, "09:00"), fin: instanteLocal(martes, "10:00") }];
    const dias = diasConHorasLibres({ reglas: REGLAS, ocupado: [], extras, duracionMin: 30, ahora: DOMINGO });
    expect(dias.find((d) => d.clave === "2026-12-22")?.horas).toHaveLength(2);
  });
});

describe("regla de 24 horas", () => {
  it("permite cambiar con 24 horas o más", () => {
    const cita = new Date("2026-12-22T19:00:00Z");
    expect(puedeCambiar(cita, new Date("2026-12-21T19:00:00Z"))).toBe(true);
    expect(puedeCambiar(cita, new Date("2026-12-21T19:00:01Z"))).toBe(false);
  });
});
