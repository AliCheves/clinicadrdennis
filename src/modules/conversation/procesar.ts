// Procesa un mensaje entrante de WhatsApp: lo registra (idempotente), aplica las barreras antes del
// piloto, corre la máquina de estados y envía las respuestas (fase-1-auditoria §2, §3 y §8).
// Usa el cliente de servicio: corre en el webhook, sin sesión de usuario.

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  enviarMensaje,
  puedeResponder,
  resumenDeSalida,
  tipoDeSalida,
  type EstadoDeEntrega,
  type MensajeEntrante,
  type Salida,
  type WhatsAppConfig,
} from "@/lib/whatsapp";
import {
  cancelarCita,
  confirmarCita,
  horasLibresParaBot,
  proximasCitas,
  reservarParaBot,
  tiposDeCita,
  type TipoDeCita,
} from "@/modules/agenda";
import { pacientesPorTelefono, registrarPaciente } from "@/modules/patients";
import type { CalendarClient } from "@/modules/sync";
import type { Database, Json } from "@/types/database";
import { abrirCaso, resolverSinRespuesta } from "./casos";
import { pausaVencida } from "./ecos";
import { avanzar, bienvenida, esConfirmacion, esEstadoBot, type ContextoBot, type EstadoBot, type Paso, type Servicios } from "./bot/maquina";

type Db = SupabaseClient<Database>;

// Pasos donde lo que escribe el paciente no se guarda (fecha de nacimiento y DUI).
const ESTADOS_SENSIBLES: EstadoBot[] = ["registro_nacimiento", "registro_dui"];

export type Enviar = (telefono: string, salida: Salida) => Promise<string | null>;

export type Dependencias = {
  db: Db;
  cal: CalendarClient | null;
  config: WhatsAppConfig;
  enlacePrivacidad: string;
  enviar?: Enviar;
  ahora?: () => Date;
};

export type ResultadoProceso = "duplicado" | "registrado" | "en_pausa" | "respondido" | "error_envio";

function tipoDeEntrada(m: MensajeEntrante): "texto" | "boton" | "lista" | "otro" {
  if (m.entrada.tipo === "texto") return "texto";
  if (m.entrada.tipo === "respuesta") return m.entrada.via;
  return "otro";
}

function cuerpoDeEntrada(m: MensajeEntrante): string | null {
  if (m.entrada.tipo === "texto") return m.entrada.texto.slice(0, 4096);
  if (m.entrada.tipo === "respuesta") return m.entrada.titulo;
  return null;
}

export function crearServicios(deps: Dependencias, telefono: string, conversacionId: string): Servicios {
  const { db, cal } = deps;
  let tipos: TipoDeCita[] | null = null;
  return {
    ahora: deps.ahora ?? (() => new Date()),
    telefono,
    enlacePrivacidad: deps.enlacePrivacidad,
    pacientes: () => pacientesPorTelefono(db, telefono),
    proximas: async () => {
      const ids = (await pacientesPorTelefono(db, telefono)).map((p) => p.id);
      return proximasCitas(db, ids, (deps.ahora ?? (() => new Date()))());
    },
    tipos: async () => (tipos ??= await tiposDeCita(db)),
    diasLibres: (duracionMin) => horasLibresParaBot(db, cal, duracionMin, (deps.ahora ?? (() => new Date()))()),
    registrar: (p) => registrarPaciente(db, p),
    reservar: (r) => reservarParaBot(db, cal, { ...r, telefono }),
    cancelar: async (citaId, motivo) => {
      const ok = await cancelarCita(db, cal, citaId, motivo);
      if (ok) await resolverSinRespuesta(db, conversacionId, citaId);
      return ok;
    },
    confirmar: async (citaId) => {
      const ok = await confirmarCita(db, citaId);
      if (ok) await resolverSinRespuesta(db, conversacionId, citaId);
      return ok;
    },
    abrirCaso: (motivo) => abrirCaso(deps, conversacionId, motivo),
  };
}

export async function procesarMensaje(deps: Dependencias, m: MensajeEntrante): Promise<ResultadoProceso> {
  const { db, config } = deps;
  const telefono = `+${m.telefono}`;
  const enviar: Enviar = deps.enviar ?? ((tel, salida) => enviarMensaje(config, tel, salida));

  // 1. Conversación (una por teléfono).
  const { data: conv, error: eConv } = await db
    .from("conversations")
    .upsert({ wa_phone: telefono }, { onConflict: "wa_phone", ignoreDuplicates: false })
    .select("id, state, context, needs_human, paused_at")
    .single();
  if (eConv || !conv) throw new Error("No se pudo abrir la conversación");

  // 2. Registrar el mensaje. El UNIQUE de wa_message_id descarta los reintentos de Meta.
  const estadoActual = conv.state;
  const sensible = ESTADOS_SENSIBLES.includes(estadoActual as EstadoBot);
  const { error: eMsg } = await db.from("messages").insert({
    conversation_id: conv.id,
    direction: "in",
    wa_message_id: m.waMessageId,
    kind: tipoDeEntrada(m),
    body: sensible ? null : cuerpoDeEntrada(m),
    created_at: m.instante.toISOString(),
  });
  if (eMsg) {
    if (eMsg.code === "23505") return "duplicado";
    throw new Error("No se pudo registrar el mensaje");
  }
  await db.from("conversations").update({ last_inbound_at: m.instante.toISOString() }).eq("id", conv.id);

  // 3. Barreras: bot apagado, teléfono fuera de la lista de prueba, o la secretaria tiene la conversación.
  if (!puedeResponder(config, telefono)) return "registrado";
  // Confirmar una cita no interrumpe a la secretaria: se registra aunque el bot esté en pausa.
  const vencida = conv.needs_human && (await pausaVencida(db, conv.id, conv.paused_at, m.instante));
  const enPausa = conv.needs_human && !vencida;
  if (enPausa && !esConfirmacion(m.entrada)) return "en_pausa";

  // 4. Máquina de estados.
  const srv = crearServicios(deps, telefono, conv.id);
  const contexto = (conv.context ?? {}) as ContextoBot;
  let resultado: Paso;
  // Tras una pausa vencida se empieza de nuevo: el flujo viejo ya no viene al caso.
  if (vencida || !esEstadoBot(estadoActual)) {
    const esMenu = m.entrada.tipo === "respuesta" && /^(menu|rec):/.test(m.entrada.id);
    resultado = esMenu ? await avanzar("menu", {}, m.entrada, srv) : bienvenida();
  } else {
    resultado = await avanzar(estadoActual, contexto, m.entrada, srv);
  }

  // 5. Guardar el estado antes de enviar: si el envío falla, el próximo mensaje sigue desde aquí.
  await db
    .from("conversations")
    .update({
      state: resultado.estado,
      context: resultado.contexto as { [key: string]: Json | undefined },
      ...(enPausa
        ? {}
        : { needs_human: resultado.pausar, paused_at: resultado.pausar ? new Date().toISOString() : null }),
      ...(resultado.contexto.pacienteId ? { patient_id: resultado.contexto.pacienteId } : {}),
    })
    .eq("id", conv.id);

  // 6. Enviar y registrar las respuestas.
  for (const salida of resultado.salidas) {
    let waId: string | null;
    try {
      waId = await enviar(telefono, salida);
    } catch {
      return "error_envio";
    }
    await db.from("messages").insert({
      conversation_id: conv.id,
      direction: "out",
      wa_message_id: waId,
      kind: tipoDeSalida(salida),
      body: resumenDeSalida(salida),
    });
  }
  return "respondido";
}

export async function registrarEstados(db: Db, estados: EstadoDeEntrega[]): Promise<void> {
  for (const e of estados) {
    await db.from("messages").update({ delivery_status: e.estado }).eq("wa_message_id", e.waMessageId);
  }
}
