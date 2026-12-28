import { describe, expect, it, vi } from "vitest";
import type { Entrada, Salida } from "@/lib/whatsapp";
import type { CitaProxima, DiaLibre, TipoDeCita } from "@/modules/agenda";
import { avanzar, type ContextoBot, type EstadoBot, type Servicios } from "@/modules/conversation";
import type { PacienteDeTelefono } from "@/modules/patients";

// Todo ficticio: "Paciente de Prueba", teléfonos 7000-xxxx y DUI no válidos.
const AHORA = new Date("2026-12-20T15:00:00Z"); // domingo 9:00 a. m.
const TIPOS: TipoDeCita[] = [
  { id: 1, codigo: "primera_vez", nombre: "Primera vez", duracionMin: 30 },
  { id: 2, codigo: "control", nombre: "Control", duracionMin: 30 },
];
const LUNES: DiaLibre = {
  dia: new Date("2026-12-21T06:00:00Z"),
  clave: "2026-12-21",
  horas: [
    { inicio: new Date("2026-12-21T19:00:00Z"), fin: new Date("2026-12-21T19:30:00Z") },
    { inicio: new Date("2026-12-21T19:30:00Z"), fin: new Date("2026-12-21T20:00:00Z") },
  ],
};

function servicios(over: Partial<Servicios> & { pacientesLista?: PacienteDeTelefono[]; citas?: CitaProxima[] } = {}) {
  const srv: Servicios = {
    ahora: () => AHORA,
    telefono: "+50370000001",
    enlacePrivacidad: "https://ejemplo.test/privacidad",
    pacientes: vi.fn(async () => over.pacientesLista ?? []),
    proximas: vi.fn(async () => over.citas ?? []),
    tipos: vi.fn(async () => TIPOS),
    diasLibres: vi.fn(async () => [LUNES]),
    registrar: vi.fn(async () => ({ ok: true as const, id: "pac-nuevo" })),
    reservar: vi.fn(async () => ({ ok: true as const, citaId: "cita-nueva" })),
    cancelar: vi.fn(async () => true),
    confirmar: vi.fn(async () => true),
    abrirCaso: vi.fn(async () => undefined),
    ...over,
  };
  return srv;
}

const boton = (id: string): Entrada => ({ tipo: "respuesta", id, titulo: id, via: "boton" });
const texto = (t: string): Entrada => ({ tipo: "texto", texto: t });
const textoDe = (s: Salida[]) => s.map((x) => ("texto" in x ? x.texto : "")).join("\n");
const ids = (s: Salida[]) =>
  s.flatMap((x) => (x.tipo === "botones" ? x.botones.map((b) => b.id) : x.tipo === "lista" ? x.filas.map((f) => f.id) : []));

async function recorrer(srv: Servicios, entradas: Entrada[], inicio: EstadoBot = "menu", ctx: ContextoBot = {}) {
  let estado = inicio;
  let contexto = ctx;
  const pasos = [];
  for (const e of entradas) {
    const p = await avanzar(estado, contexto, e, srv);
    pasos.push(p);
    estado = p.estado;
    contexto = p.contexto;
  }
  return pasos;
}

describe("agendar como paciente nuevo", () => {
  it("pide consentimiento y datos, registra con el DUI y agenda", async () => {
    const srv = servicios();
    const pasos = await recorrer(srv, [
      boton("menu:agendar"),
      boton("consent:si"),
      texto("Paciente de Prueba"),
      texto("15/03/1980"),
      boton("correo:no"),
      texto("00000001-0"),
      boton("tipo:1"),
      { tipo: "respuesta", id: "dia:2026-12-21", titulo: "Lun 21 dic", via: "lista" },
      { tipo: "respuesta", id: "hora:2026-12-21T19:30:00.000Z", titulo: "1:30 p.m.", via: "lista" },
      boton("conf:si"),
    ]);

    expect(pasos.map((p) => p.estado)).toEqual([
      "consentimiento",
      "registro_nombre",
      "registro_nacimiento",
      "registro_correo",
      "registro_dui",
      "elegir_tipo",
      "elegir_dia",
      "elegir_hora",
      "confirmar",
      "menu",
    ]);
    expect(textoDe(pasos[0].salidas)).toContain("https://ejemplo.test/privacidad");
    expect(srv.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: "Paciente de Prueba", nacimiento: "1980-03-15", dui: "000000010", correo: null, telefono: "+50370000001" }),
    );
    expect(srv.reservar).toHaveBeenCalledWith(
      expect.objectContaining({ pacienteId: "pac-nuevo", inicio: new Date("2026-12-21T19:30:00.000Z"), tipo: TIPOS[0] }),
    );
    expect(textoDe(pasos.at(-1)!.salidas)).toContain("quedó agendada");
  });

  it("no guarda la fecha de nacimiento ni el DUI, y el DUI nunca entra al contexto", async () => {
    const srv = servicios();
    const pasos = await recorrer(srv, [
      boton("menu:agendar"),
      boton("consent:si"),
      texto("Paciente de Prueba"),
      texto("15/03/1980"),
      boton("correo:no"),
      texto("00000001-0"),
    ]);
    expect(pasos[3].guardarEntrada).toBe(false); // fecha de nacimiento
    expect(pasos[5].guardarEntrada).toBe(false); // DUI
    for (const p of pasos) expect(JSON.stringify(p.contexto)).not.toMatch(/00000001|000000010/);
  });

  it("sin DUI (por ejemplo, un menor) registra igual", async () => {
    const srv = servicios();
    await recorrer(srv, [boton("menu:agendar"), boton("consent:si"), texto("Paciente de Prueba"), texto("01/01/2015"), boton("correo:no"), boton("dui:no")]);
    expect(srv.registrar).toHaveBeenCalledWith(expect.objectContaining({ dui: null }));
  });

  it("si no acepta el aviso no guarda nada", async () => {
    const srv = servicios();
    const pasos = await recorrer(srv, [boton("menu:agendar"), boton("consent:no")]);
    expect(pasos[1].estado).toBe("menu");
    expect(srv.registrar).not.toHaveBeenCalled();
  });

  it("un DUI repetido pasa el caso a la clínica y pausa el bot", async () => {
    const srv = servicios({ registrar: vi.fn(async () => ({ ok: false as const, motivo: "dui_duplicado" as const })) });
    const pasos = await recorrer(srv, [
      boton("menu:agendar"),
      boton("consent:si"),
      texto("Paciente de Prueba"),
      texto("15/03/1980"),
      boton("correo:no"),
      texto("00000001-0"),
    ]);
    expect(pasos.at(-1)).toMatchObject({ estado: "con_persona", pausar: true, guardarEntrada: false });
    expect(srv.abrirCaso).toHaveBeenCalled();
  });

  it("'menú' interrumpe el registro, pero 'hola' se toma como respuesta", async () => {
    const srv = servicios();
    const [p1] = await recorrer(srv, [texto("menú")], "registro_nombre", { registro: {} });
    expect(p1.estado).toBe("menu");
    const [p2] = await recorrer(srv, [texto("hola")], "registro_nombre", { registro: {} });
    expect(p2.estado).toBe("registro_nombre");
  });
});

describe("agendar como paciente conocido", () => {
  const conocido = { id: "pac-1", nombre: "Paciente de Prueba", correo: null };

  it("pregunta para quién es la cita y ofrece otra persona", async () => {
    const srv = servicios({ pacientesLista: [conocido] });
    const [p] = await recorrer(srv, [boton("menu:agendar")]);
    expect(p.estado).toBe("elegir_paciente");
    expect(ids(p.salidas)).toEqual(["pac:pac-1", "pac:nuevo"]);
  });

  it("no agenda una segunda cita si ya tiene una próxima", async () => {
    const cita: CitaProxima = {
      id: "c1",
      pacienteId: "pac-1",
      paciente: "Paciente de Prueba",
      inicio: new Date("2026-12-23T21:00:00Z"),
      fin: new Date("2026-12-23T21:30:00Z"),
      tipo: "Control",
      tipoId: 2,
      estado: "programada",
    };
    const srv = servicios({ pacientesLista: [conocido], citas: [cita] });
    const pasos = await recorrer(srv, [boton("menu:agendar"), { tipo: "respuesta", id: "pac:pac-1", titulo: "", via: "lista" }]);
    expect(pasos[1].estado).toBe("menu");
    expect(textoDe(pasos[1].salidas)).toContain("ya tiene una cita");
  });

  it("si la hora se ocupa al confirmar, vuelve a mostrar los días", async () => {
    const srv = servicios({ reservar: vi.fn(async () => ({ ok: false as const, motivo: "ocupada" as const })) });
    const ctx: ContextoBot = { intencion: "agendar", pacienteId: "pac-1", pacienteNombre: "Paciente de Prueba", tipoId: 2, horaInicio: "2026-12-21T19:00:00.000Z" };
    const [p] = await recorrer(srv, [boton("conf:si")], "confirmar", ctx);
    expect(p.estado).toBe("elegir_dia");
    expect(textoDe(p.salidas)).toContain("se acaba de ocupar");
  });

  it("sin horas libres ofrece hablar con la clínica", async () => {
    const srv = servicios({ diasLibres: vi.fn(async () => []) });
    const [p] = await recorrer(srv, [boton("tipo:2")], "elegir_tipo", { pacienteId: "pac-1", pacienteNombre: "Paciente de Prueba" });
    expect(p.estado).toBe("menu");
    expect(ids(p.salidas)).toContain("menu:clinica");
  });

  it("si Calendar falla, no agenda y lo dice", async () => {
    const srv = servicios({ diasLibres: vi.fn(async () => Promise.reject(new Error("caído"))) });
    const [p] = await recorrer(srv, [boton("tipo:2")], "elegir_tipo", { pacienteId: "pac-1", pacienteNombre: "Paciente de Prueba" });
    expect(textoDe(p.salidas)).toContain("No puedo ver la agenda");
  });
});

describe("mi cita", () => {
  const citaLejana: CitaProxima = {
    id: "c1",
    pacienteId: "pac-1",
    paciente: "Paciente de Prueba",
    inicio: new Date("2026-12-23T21:00:00Z"),
    fin: new Date("2026-12-23T21:30:00Z"),
    tipo: "Control",
    tipoId: 2,
    estado: "programada",
  };

  it("cancela con confirmación", async () => {
    const srv = servicios({ citas: [citaLejana] });
    const pasos = await recorrer(srv, [boton("menu:mi_cita"), boton("mi:cancelar"), boton("cancel:si")]);
    expect(pasos.map((p) => p.estado)).toEqual(["mi_cita", "cancelar_confirmar", "menu"]);
    expect(srv.cancelar).toHaveBeenCalledWith("c1", "Cancelada por el paciente");
  });

  it("con menos de 24 horas pasa a la clínica", async () => {
    const cercana = { ...citaLejana, inicio: new Date("2026-12-21T13:00:00Z") };
    const srv = servicios({ citas: [cercana] });
    const pasos = await recorrer(srv, [boton("menu:mi_cita"), boton("mi:cancelar")]);
    expect(pasos[1]).toMatchObject({ estado: "con_persona", pausar: true });
    expect(srv.cancelar).not.toHaveBeenCalled();
    expect(srv.abrirCaso).toHaveBeenCalled();
  });

  it("reprograma: agenda la nueva y luego cancela la anterior", async () => {
    const srv = servicios({ citas: [citaLejana] });
    await recorrer(srv, [
      boton("menu:mi_cita"),
      boton("mi:reprogramar"),
      { tipo: "respuesta", id: "dia:2026-12-21", titulo: "", via: "lista" },
      { tipo: "respuesta", id: "hora:2026-12-21T19:00:00.000Z", titulo: "", via: "lista" },
      boton("conf:si"),
    ]);
    expect(srv.reservar).toHaveBeenCalledWith(expect.objectContaining({ pacienteId: "pac-1", tipo: TIPOS[1] }));
    expect(srv.cancelar).toHaveBeenCalledWith("c1", "Reprogramada por el paciente");
    const ordenReserva = (srv.reservar as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    const ordenCancelar = (srv.cancelar as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    expect(ordenReserva).toBeLessThan(ordenCancelar);
  });

  it("sin citas lo dice y ofrece agendar", async () => {
    const [p] = await recorrer(servicios(), [boton("menu:mi_cita")]);
    expect(ids(p.salidas)).toContain("menu:agendar");
  });
});

describe("cuando el bot no entiende", () => {
  it("a la segunda vez pasa a la clínica y se pausa", async () => {
    const srv = servicios();
    const pasos = await recorrer(srv, [texto("quiero ver al doctor"), texto("por favor")]);
    expect(pasos[0].estado).toBe("menu");
    expect(pasos[1]).toMatchObject({ estado: "con_persona", pausar: true });
    expect(srv.abrirCaso).toHaveBeenCalledTimes(1);
  });

  it("fotos y audios no se procesan", async () => {
    const [p] = await recorrer(servicios(), [{ tipo: "otro" }]);
    expect(textoDe(p.salidas)).toContain("solo puedo leer texto");
  });

  it("'Hablar con la clínica' abre un caso desde cualquier paso", async () => {
    const srv = servicios();
    const [p] = await recorrer(srv, [boton("menu:clinica")], "elegir_hora", { tipoId: 1 });
    expect(p).toMatchObject({ estado: "con_persona", pausar: true });
    expect(srv.abrirCaso).toHaveBeenCalled();
  });
});

describe("botones de los recordatorios", () => {
  const ID = "40000000-0000-0000-0000-000000000001";
  const cita: CitaProxima = {
    id: ID,
    pacienteId: "p1",
    paciente: "Paciente de Prueba Uno",
    inicio: new Date("2026-12-23T21:00:00Z"),
    fin: new Date("2026-12-23T21:30:00Z"),
    tipo: "Control",
    tipoId: 2,
    estado: "programada",
  };

  it("confirma sin perder el paso en que iba el paciente", async () => {
    const srv = servicios({ citas: [cita] });
    const ctx: ContextoBot = { intencion: "agendar", registro: { nombre: "Paciente de Prueba Dos" } };
    const p = await avanzar("registro_nacimiento", ctx, boton(`rec:confirmar:${ID}`), srv);
    expect(srv.confirmar).toHaveBeenCalledWith(ID);
    expect(p).toMatchObject({ estado: "registro_nacimiento", contexto: ctx, pausar: false });
    expect(textoDe(p.salidas)).toContain("miércoles 23 de diciembre a las 3:00");
  });

  it("no toca la cita de otro teléfono", async () => {
    const srv = servicios({ citas: [] });
    const p = await avanzar("menu", {}, boton(`rec:confirmar:${ID}`), srv);
    expect(srv.confirmar).not.toHaveBeenCalled();
    expect(textoDe(p.salidas)).toContain("ya no está activa");
  });

  it("cancelar pide confirmación y con menos de 24 horas pasa a la clínica", async () => {
    const p = await avanzar("menu", {}, boton(`rec:cancelar:${ID}`), servicios({ citas: [cita] }));
    expect(p.estado).toBe("cancelar_confirmar");
    const pronto = { ...cita, inicio: new Date(AHORA.getTime() + 3 * 3_600_000) };
    const srv = servicios({ citas: [pronto] });
    const q = await avanzar("menu", {}, boton(`rec:cancelar:${ID}`), srv);
    expect(q.pausar).toBe(true);
    expect(srv.cancelar).not.toHaveBeenCalled();
  });

  it("reprogramar lleva a elegir día", async () => {
    const p = await avanzar("menu", {}, boton(`rec:reprogramar:${ID}`), servicios({ citas: [cita] }));
    expect(p).toMatchObject({ estado: "elegir_dia", contexto: { intencion: "reprogramar", citaId: ID } });
  });
});
