// Máquina de estados del bot (fase-1-auditoria §3, ADR-0004). Determinista: botones, listas y unas
// pocas palabras clave. No toca la red ni la base directamente: usa los `Servicios` que le pasan,
// así se prueba entera con dobles en Vitest.

import { bot, motivosCaso, VERSION_CONSENTIMIENTO } from "@/config/content/bot";
import type { Entrada, Salida } from "@/lib/whatsapp";
import {
  etiquetaCuando,
  etiquetaDia,
  etiquetaDiaCorta,
  etiquetaFechaHora,
  hora,
  puedeCambiar,
  type CitaProxima,
  type DiaLibre,
  type ResultadoReserva,
  type TipoDeCita,
} from "@/modules/agenda";
import {
  validarCorreo,
  validarDui,
  validarNacimiento,
  validarNombre,
  type NuevoPaciente,
  type PacienteDeTelefono,
  type ResultadoAlta,
} from "@/modules/patients";

export type EstadoBot =
  | "menu"
  | "elegir_paciente"
  | "consentimiento"
  | "registro_nombre"
  | "registro_nacimiento"
  | "registro_correo"
  | "registro_dui"
  | "elegir_tipo"
  | "elegir_dia"
  | "elegir_hora"
  | "confirmar"
  | "elegir_cita"
  | "mi_cita"
  | "cancelar_confirmar"
  | "con_persona";

// Se guarda en `conversations.context` (jsonb). Nunca lleva el DUI: se pide al final y se cifra al momento.
export type ContextoBot = {
  intencion?: "agendar" | "reprogramar";
  pacienteId?: string;
  pacienteNombre?: string;
  registro?: { nombre?: string; nacimiento?: string; correo?: string | null; consentimientoEn?: string };
  tipoId?: number;
  dia?: string;
  horaInicio?: string;
  citaId?: string;
  fallos?: number;
};

export type Servicios = {
  ahora: () => Date;
  telefono: string; // E.164 con "+"
  enlacePrivacidad: string;
  pacientes: () => Promise<PacienteDeTelefono[]>;
  proximas: () => Promise<CitaProxima[]>;
  tipos: () => Promise<TipoDeCita[]>;
  diasLibres: (duracionMin: number) => Promise<DiaLibre[]>;
  registrar: (p: NuevoPaciente) => Promise<ResultadoAlta>;
  reservar: (r: { pacienteId: string; nombre: string; tipo: TipoDeCita; inicio: Date }) => Promise<ResultadoReserva>;
  cancelar: (citaId: string, motivo: string) => Promise<boolean>;
  confirmar: (citaId: string) => Promise<boolean>;
  abrirCaso: (motivo: string) => Promise<void>;
};

export type Paso = {
  estado: EstadoBot;
  contexto: ContextoBot;
  salidas: Salida[];
  // false: el texto que escribió el paciente no se guarda en `messages.body` (fecha de nacimiento, DUI).
  guardarEntrada: boolean;
  // true: la secretaria toma la conversación y el bot deja de responder.
  pausar: boolean;
};

const PALABRAS_MENU = /^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|men[uú]|inicio|empezar)(?=$|[\s!.,?¡¿])/iu;
const ESTADOS_DE_TEXTO: EstadoBot[] = ["registro_nombre", "registro_nacimiento", "registro_correo", "registro_dui"];

// --- Salidas reutilizables ---

function menu(texto: string = bot.saludo): Salida {
  return {
    tipo: "botones",
    texto,
    botones: [
      { id: "menu:agendar", titulo: bot.menuBotones.agendar },
      { id: "menu:mi_cita", titulo: bot.menuBotones.miCita },
      { id: "menu:clinica", titulo: bot.menuBotones.clinica },
    ],
  };
}

function conMenuYClinica(texto: string): Salida {
  return {
    tipo: "botones",
    texto,
    botones: [
      { id: "menu:clinica", titulo: bot.menuBotones.clinica },
      { id: "menu:inicio", titulo: bot.volverMenu },
    ],
  };
}

function listaDias(dias: DiaLibre[]): Salida {
  return {
    tipo: "lista",
    texto: bot.elegirDia,
    boton: bot.elegirDiaBoton,
    filas: dias.slice(0, 10).map((d) => ({
      id: `dia:${d.clave}`,
      titulo: etiquetaDiaCorta(d.dia),
      descripcion: bot.horasLibres(d.horas.length),
    })),
  };
}

function listaHoras(dia: DiaLibre): Salida {
  return {
    tipo: "lista",
    texto: bot.elegirHora(etiquetaDia(dia.dia)),
    boton: bot.elegirHoraBoton,
    filas: dia.horas.slice(0, 10).map((h) => ({ id: `hora:${h.inicio.toISOString()}`, titulo: hora(h.inicio) })),
  };
}

function botonesTipo(nombre: string, tipos: TipoDeCita[]): Salida {
  return {
    tipo: "botones",
    texto: bot.elegirTipo(nombre),
    botones: tipos.slice(0, 3).map((t) => ({ id: `tipo:${t.id}`, titulo: t.nombre })),
  };
}

// --- Resultados ---

function paso(estado: EstadoBot, contexto: ContextoBot, salidas: Salida[], extra: Partial<Paso> = {}): Paso {
  return { estado, contexto, salidas, guardarEntrada: true, pausar: false, ...extra };
}

async function aClinica(srv: Servicios, motivo: string, texto: string = bot.conClinica, extra: Partial<Paso> = {}): Promise<Paso> {
  await srv.abrirCaso(motivo);
  return paso("con_persona", {}, [{ tipo: "texto", texto }], { pausar: true, ...extra });
}

async function noEntendido(estado: EstadoBot, ctx: ContextoBot, srv: Servicios, texto: string = bot.noEntendi): Promise<Paso> {
  const fallos = (ctx.fallos ?? 0) + 1;
  if (fallos >= 2) return aClinica(srv, motivosCaso.noEntendio);
  const repetir = await indicacion(estado, ctx, srv);
  return paso(estado, { ...ctx, fallos }, [{ tipo: "texto", texto }, ...repetir.salidas], { estado: repetir.estado });
}

// Vuelve a mostrar lo que el estado espera (para "no entendí").
async function indicacion(estado: EstadoBot, ctx: ContextoBot, srv: Servicios): Promise<{ estado: EstadoBot; salidas: Salida[] }> {
  switch (estado) {
    case "consentimiento":
      return { estado, salidas: [consentimiento(srv)] };
    case "registro_nombre":
      return { estado, salidas: [{ tipo: "texto", texto: bot.pedirNombre }] };
    case "registro_nacimiento":
      return { estado, salidas: [{ tipo: "texto", texto: bot.pedirNacimiento }] };
    case "registro_correo":
      return { estado, salidas: [pedirCorreo()] };
    case "registro_dui":
      return { estado, salidas: [pedirDui()] };
    case "elegir_tipo":
      return { estado, salidas: [botonesTipo(ctx.pacienteNombre ?? "", await srv.tipos())] };
    case "elegir_dia":
    case "elegir_hora":
    case "confirmar": {
      const r = await mostrarDias(ctx, srv);
      return { estado: r.estado, salidas: r.salidas };
    }
    case "elegir_paciente": {
      const r = await empezarAgendar(srv);
      return { estado: r.estado, salidas: r.salidas };
    }
    case "mi_cita":
    case "elegir_cita":
    case "cancelar_confirmar": {
      const r = await empezarMiCita(srv);
      return { estado: r.estado, salidas: r.salidas };
    }
    default:
      return { estado: "menu", salidas: [menu()] };
  }
}

function consentimiento(srv: Servicios): Salida {
  return {
    tipo: "botones",
    texto: bot.consentimiento(srv.enlacePrivacidad),
    botones: [
      { id: "consent:si", titulo: bot.consentimientoBotones.si },
      { id: "consent:no", titulo: bot.consentimientoBotones.no },
    ],
  };
}

function pedirCorreo(): Salida {
  return { tipo: "botones", texto: bot.pedirCorreo, botones: [{ id: "correo:no", titulo: bot.sinCorreo }] };
}

function pedirDui(): Salida {
  return { tipo: "botones", texto: bot.pedirDui, botones: [{ id: "dui:no", titulo: bot.sinDui }] };
}

// --- Flujos ---

async function empezarAgendar(srv: Servicios): Promise<Paso> {
  const pacientes = await srv.pacientes();
  if (pacientes.length === 0) {
    return paso("consentimiento", { intencion: "agendar" }, [consentimiento(srv)]);
  }
  return paso("elegir_paciente", { intencion: "agendar" }, [
    {
      tipo: "lista",
      texto: bot.elegirPaciente,
      boton: bot.elegirPacienteBoton,
      filas: [
        ...pacientes.slice(0, 9).map((p) => ({ id: `pac:${p.id}`, titulo: p.nombre })),
        { id: "pac:nuevo", titulo: bot.otraPersona },
      ],
    },
  ]);
}

async function elegirTipo(ctx: ContextoBot, srv: Servicios): Promise<Paso> {
  const tipos = await srv.tipos();
  return paso("elegir_tipo", ctx, [botonesTipo(ctx.pacienteNombre ?? "", tipos)]);
}

async function diasDisponibles(ctx: ContextoBot, srv: Servicios): Promise<{ tipo: TipoDeCita; dias: DiaLibre[] } | null> {
  const tipo = (await srv.tipos()).find((t) => t.id === ctx.tipoId);
  if (!tipo) return null;
  return { tipo, dias: await srv.diasLibres(tipo.duracionMin) };
}

async function mostrarDias(ctx: ContextoBot, srv: Servicios, aviso?: string): Promise<Paso> {
  let datos: Awaited<ReturnType<typeof diasDisponibles>>;
  try {
    datos = await diasDisponibles(ctx, srv);
  } catch {
    return paso("menu", {}, [conMenuYClinica(bot.agendaNoDisponible)]);
  }
  if (!datos) return elegirTipo(ctx, srv);
  if (datos.dias.length === 0) return paso("menu", {}, [conMenuYClinica(bot.sinDias)]);
  const salidas: Salida[] = aviso ? [{ tipo: "texto", texto: aviso }] : [];
  return paso("elegir_dia", { ...ctx, dia: undefined, horaInicio: undefined }, [...salidas, listaDias(datos.dias)]);
}

async function empezarMiCita(srv: Servicios): Promise<Paso> {
  const citas = await srv.proximas();
  if (citas.length === 0) {
    return paso("menu", {}, [
      {
        tipo: "botones",
        texto: bot.sinCitas,
        botones: [
          { id: "menu:agendar", titulo: bot.menuBotones.agendar },
          { id: "menu:clinica", titulo: bot.menuBotones.clinica },
        ],
      },
    ]);
  }
  if (citas.length === 1) return detalleCita(citas[0]);
  return paso("elegir_cita", {}, [
    {
      tipo: "lista",
      texto: bot.elegirCita,
      boton: bot.elegirCitaBoton,
      filas: citas.slice(0, 10).map((c) => ({
        id: `cita:${c.id}`,
        titulo: etiquetaFechaHora(c.inicio),
        descripcion: `${c.paciente}${c.tipo ? ` · ${c.tipo}` : ""}`,
      })),
    },
  ]);
}

function detalleCita(c: CitaProxima): Paso {
  return paso("mi_cita", { citaId: c.id, pacienteId: c.pacienteId, pacienteNombre: c.paciente, tipoId: c.tipoId ?? undefined }, [
    {
      tipo: "botones",
      texto: bot.detalleCita(c.paciente, c.tipo ?? "", etiquetaCuando(c.inicio)),
      botones: [
        { id: "mi:reprogramar", titulo: bot.miCitaBotones.reprogramar },
        { id: "mi:cancelar", titulo: bot.miCitaBotones.cancelar },
        { id: "menu:inicio", titulo: bot.volverMenu },
      ],
    },
  ]);
}

async function citaDelContexto(ctx: ContextoBot, srv: Servicios): Promise<CitaProxima | null> {
  if (!ctx.citaId) return null;
  return (await srv.proximas()).find((c) => c.id === ctx.citaId) ?? null;
}

// Botones de los recordatorios: "rec:<acción>:<cita>". Llegan días después, en cualquier estado.
const BOTON_RECORDATORIO = /^rec:(confirmar|reprogramar|cancelar):([0-9a-f-]{36})$/i;

export function esConfirmacion(entrada: Entrada): boolean {
  return entrada.tipo === "respuesta" && BOTON_RECORDATORIO.exec(entrada.id)?.[1] === "confirmar";
}

async function desdeRecordatorio(estado: EstadoBot, ctx: ContextoBot, accion: string, citaId: string, srv: Servicios): Promise<Paso> {
  // `proximas` solo trae citas de los pacientes de este teléfono: nadie toca la cita de otro.
  const cita = (await srv.proximas()).find((c) => c.id === citaId);
  if (!cita) {
    const r = await empezarMiCita(srv);
    // Al confirmar no se cambia el estado: la secretaria podría tener la conversación.
    return accion === "confirmar"
      ? paso(estado, ctx, [{ tipo: "texto", texto: bot.citaNoVigente }])
      : { ...r, salidas: [{ tipo: "texto", texto: bot.citaNoVigente }, ...r.salidas] };
  }
  if (accion === "confirmar") {
    const ok = await srv.confirmar(cita.id);
    return paso(estado, ctx, [
      { tipo: "texto", texto: ok ? bot.confirmada(cita.paciente, etiquetaCuando(cita.inicio)) : bot.confirmacionError },
    ]);
  }
  return avanzar(
    "mi_cita",
    detalleCita(cita).contexto,
    { tipo: "respuesta", id: `mi:${accion}`, titulo: "", via: "boton" },
    srv,
  );
}

// --- Entrada principal ---

export async function avanzar(estado: EstadoBot, ctx: ContextoBot, entrada: Entrada, srv: Servicios): Promise<Paso> {
  const id = entrada.tipo === "respuesta" ? entrada.id : null;
  const texto = entrada.tipo === "texto" ? entrada.texto.trim() : null;

  if (entrada.tipo === "otro") return noEntendido(estado, ctx, srv, bot.soloTexto);

  const rec = id ? BOTON_RECORDATORIO.exec(id) : null;
  if (rec) return desdeRecordatorio(estado, ctx, rec[1].toLowerCase(), rec[2], srv);

  // Acciones del menú: valen desde cualquier estado (botones viejos incluidos).
  if (id === "menu:agendar") return empezarAgendar(srv);
  if (id === "menu:mi_cita") return empezarMiCita(srv);
  if (id === "menu:clinica") return aClinica(srv, motivosCaso.pidioClinica);
  if (id === "menu:inicio") return paso("menu", {}, [menu()]);
  if (texto !== null && PALABRAS_MENU.test(texto) && (!ESTADOS_DE_TEXTO.includes(estado) || /^men[uú][.!]?$/iu.test(texto))) {
    return paso("menu", {}, [menu()]);
  }

  switch (estado) {
    case "menu":
    case "con_persona":
      return noEntendido("menu", ctx, srv);

    case "elegir_paciente": {
      if (id === "pac:nuevo") return paso("consentimiento", { intencion: "agendar" }, [consentimiento(srv)]);
      if (id?.startsWith("pac:")) {
        const paciente = (await srv.pacientes()).find((p) => p.id === id.slice(4));
        if (!paciente) return empezarAgendar(srv);
        const tiene = (await srv.proximas()).find((c) => c.pacienteId === paciente.id);
        if (tiene) return paso("menu", {}, [menu(bot.yaTieneCita(paciente.nombre, etiquetaCuando(tiene.inicio)))]);
        return elegirTipo({ intencion: "agendar", pacienteId: paciente.id, pacienteNombre: paciente.nombre }, srv);
      }
      return noEntendido(estado, ctx, srv);
    }

    case "consentimiento": {
      if (id === "consent:si") {
        return paso(
          "registro_nombre",
          { ...ctx, registro: { consentimientoEn: srv.ahora().toISOString() }, fallos: 0 },
          [{ tipo: "texto", texto: bot.pedirNombre }],
        );
      }
      if (id === "consent:no") return paso("menu", {}, [conMenuYClinica(bot.sinConsentimiento)]);
      return noEntendido(estado, ctx, srv);
    }

    case "registro_nombre": {
      const nombre = texto !== null ? validarNombre(texto) : null;
      if (!nombre) return paso(estado, ctx, [{ tipo: "texto", texto: bot.nombreInvalido }]);
      return paso("registro_nacimiento", { ...ctx, registro: { ...ctx.registro, nombre } }, [
        { tipo: "texto", texto: bot.pedirNacimiento },
      ]);
    }

    case "registro_nacimiento": {
      const nacimiento = texto !== null ? validarNacimiento(texto, srv.ahora()) : null;
      if (!nacimiento) return paso(estado, ctx, [{ tipo: "texto", texto: bot.nacimientoInvalido }], { guardarEntrada: false });
      return paso("registro_correo", { ...ctx, registro: { ...ctx.registro, nacimiento } }, [pedirCorreo()], {
        guardarEntrada: false,
      });
    }

    case "registro_correo": {
      if (id === "correo:no") return paso("registro_dui", { ...ctx, registro: { ...ctx.registro, correo: null } }, [pedirDui()]);
      const correo = texto !== null ? validarCorreo(texto) : null;
      if (!correo) return paso(estado, ctx, [{ tipo: "texto", texto: bot.correoInvalido }, pedirCorreo()]);
      return paso("registro_dui", { ...ctx, registro: { ...ctx.registro, correo } }, [pedirDui()]);
    }

    case "registro_dui": {
      const sinDui = id === "dui:no";
      const dui = sinDui ? null : texto !== null ? validarDui(texto) : null;
      if (!sinDui && !dui) return paso(estado, ctx, [{ tipo: "texto", texto: bot.duiInvalido }, pedirDui()], { guardarEntrada: false });
      const r = ctx.registro;
      if (!r?.nombre || !r.nacimiento || !r.consentimientoEn) return empezarAgendar(srv);
      const alta = await srv.registrar({
        nombre: r.nombre,
        telefono: srv.telefono,
        nacimiento: r.nacimiento,
        dui,
        correo: r.correo ?? null,
        versionConsentimiento: VERSION_CONSENTIMIENTO,
        consentimientoEn: new Date(r.consentimientoEn),
      });
      if (!alta.ok && alta.motivo === "dui_duplicado") {
        return aClinica(srv, motivosCaso.duiDuplicado, bot.duiDuplicado, { guardarEntrada: false });
      }
      if (!alta.ok) return paso("menu", {}, [conMenuYClinica(bot.registroError)], { guardarEntrada: false });
      const siguiente = await elegirTipo({ intencion: "agendar", pacienteId: alta.id, pacienteNombre: r.nombre }, srv);
      return { ...siguiente, guardarEntrada: false };
    }

    case "elegir_tipo": {
      const tipoId = id?.startsWith("tipo:") ? Number(id.slice(5)) : NaN;
      if (!Number.isInteger(tipoId) || !(await srv.tipos()).some((t) => t.id === tipoId)) return noEntendido(estado, ctx, srv);
      return mostrarDias({ ...ctx, tipoId, fallos: 0 }, srv);
    }

    case "elegir_dia": {
      if (!id?.startsWith("dia:")) return noEntendido(estado, ctx, srv);
      let datos: Awaited<ReturnType<typeof diasDisponibles>>;
      try {
        datos = await diasDisponibles(ctx, srv);
      } catch {
        return paso("menu", {}, [conMenuYClinica(bot.agendaNoDisponible)]);
      }
      if (!datos) return elegirTipo(ctx, srv);
      const dia = datos.dias.find((d) => d.clave === id.slice(4));
      if (!dia) return mostrarDias(ctx, srv, bot.diaSinHoras);
      return paso("elegir_hora", { ...ctx, dia: dia.clave, fallos: 0 }, [listaHoras(dia)]);
    }

    case "elegir_hora": {
      if (id?.startsWith("dia:")) return avanzar("elegir_dia", ctx, entrada, srv);
      if (!id?.startsWith("hora:")) return noEntendido(estado, ctx, srv);
      const inicio = new Date(id.slice(5));
      if (Number.isNaN(inicio.getTime())) return noEntendido(estado, ctx, srv);
      const tipo = (await srv.tipos()).find((t) => t.id === ctx.tipoId);
      if (!tipo || !ctx.pacienteNombre) return empezarAgendar(srv);
      return paso("confirmar", { ...ctx, horaInicio: inicio.toISOString(), fallos: 0 }, [
        {
          tipo: "botones",
          texto: bot.confirmar(ctx.pacienteNombre, tipo.nombre, etiquetaCuando(inicio)),
          botones: [
            { id: "conf:si", titulo: bot.confirmarBotones.si },
            { id: "conf:cambiar", titulo: bot.confirmarBotones.cambiar },
            { id: "menu:inicio", titulo: bot.volverMenu },
          ],
        },
      ]);
    }

    case "confirmar": {
      if (id === "conf:cambiar") return mostrarDias(ctx, srv);
      if (id !== "conf:si") return noEntendido(estado, ctx, srv);
      const tipo = (await srv.tipos()).find((t) => t.id === ctx.tipoId);
      if (!tipo || !ctx.pacienteId || !ctx.pacienteNombre || !ctx.horaInicio) return empezarAgendar(srv);
      const inicio = new Date(ctx.horaInicio);
      const r = await srv.reservar({ pacienteId: ctx.pacienteId, nombre: ctx.pacienteNombre, tipo, inicio });
      if (!r.ok && r.motivo === "ocupada") return mostrarDias(ctx, srv, bot.horaOcupada);
      if (!r.ok) return paso("menu", {}, [conMenuYClinica(bot.reservaError)]);
      if (ctx.intencion === "reprogramar" && ctx.citaId) {
        const cancelada = await srv.cancelar(ctx.citaId, "Reprogramada por el paciente");
        if (!cancelada) await srv.abrirCaso(motivosCaso.reprogramacionIncompleta);
        return paso("menu", {}, [{ tipo: "texto", texto: bot.reprogramada(ctx.pacienteNombre, etiquetaCuando(inicio)) }]);
      }
      return paso("menu", {}, [{ tipo: "texto", texto: bot.agendada(ctx.pacienteNombre, tipo.nombre, etiquetaCuando(inicio)) }]);
    }

    case "elegir_cita": {
      if (!id?.startsWith("cita:")) return noEntendido(estado, ctx, srv);
      const cita = (await srv.proximas()).find((c) => c.id === id.slice(5));
      return cita ? detalleCita(cita) : empezarMiCita(srv);
    }

    case "mi_cita": {
      if (id !== "mi:cancelar" && id !== "mi:reprogramar") return noEntendido(estado, ctx, srv);
      const cita = await citaDelContexto(ctx, srv);
      if (!cita) return empezarMiCita(srv);
      if (!puedeCambiar(cita.inicio, srv.ahora())) return aClinica(srv, motivosCaso.menosDe24h, bot.menosDe24h);
      if (id === "mi:cancelar") {
        return paso("cancelar_confirmar", { ...ctx, fallos: 0 }, [
          {
            tipo: "botones",
            texto: bot.confirmarCancelacion(etiquetaCuando(cita.inicio)),
            botones: [
              { id: "cancel:si", titulo: bot.cancelarBotones.si },
              { id: "cancel:no", titulo: bot.cancelarBotones.no },
            ],
          },
        ]);
      }
      return mostrarDias(
        { intencion: "reprogramar", citaId: cita.id, pacienteId: cita.pacienteId, pacienteNombre: cita.paciente, tipoId: cita.tipoId ?? undefined },
        srv,
      );
    }

    case "cancelar_confirmar": {
      if (id === "cancel:no") return paso("menu", {}, [menu()]);
      if (id !== "cancel:si") return noEntendido(estado, ctx, srv);
      const cita = await citaDelContexto(ctx, srv);
      if (!cita) return empezarMiCita(srv);
      if (!puedeCambiar(cita.inicio, srv.ahora())) return aClinica(srv, motivosCaso.menosDe24h, bot.menosDe24h);
      const ok = await srv.cancelar(cita.id, "Cancelada por el paciente");
      if (!ok) return aClinica(srv, motivosCaso.cancelacionFallida, bot.cancelacionError);
      return paso("menu", {}, [{ tipo: "texto", texto: bot.cancelada }]);
    }
  }
}

// Primer mensaje de una conversación nueva o de una que la secretaria devolvió al bot.
export function bienvenida(): Paso {
  return paso("menu", {}, [menu()]);
}

export const ESTADO_INICIAL: EstadoBot = "menu";

export function esEstadoBot(valor: string): valor is EstadoBot {
  return [
    "menu",
    "elegir_paciente",
    "consentimiento",
    "registro_nombre",
    "registro_nacimiento",
    "registro_correo",
    "registro_dui",
    "elegir_tipo",
    "elegir_dia",
    "elegir_hora",
    "confirmar",
    "elegir_cita",
    "mi_cita",
    "cancelar_confirmar",
    "con_persona",
  ].includes(valor);
}
