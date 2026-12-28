// Una pasada del cron: programa, envía y revisa quién no respondió (reminders § Flujos).
// Cada recordatorio se envía a lo sumo una vez (ADR-0012): ante la duda, no se reenvía.

import type { SupabaseClient } from "@supabase/supabase-js";
import { correoRecordatorio, plantillaDosDias, plantillaMismoDia } from "@/config/content/recordatorios";
import { motivoSinRespuesta } from "@/config/content/bot";
import { enviarCorreo, type Correo, type CorreoConfig } from "@/lib/email";
import { enviarMensaje, puedeResponder, type WhatsAppConfig } from "@/lib/whatsapp";
import { citaParaAviso, citasParaRecordar, etiquetaCuando, type CitaParaAviso } from "@/modules/agenda";
import { abrirCasoDeTelefono, registrarPlantilla, type Enviar } from "@/modules/conversation";
import type { Database } from "@/types/database";
import { HORAS_SIN_RESPUESTA, horaDeEnvio, venceEnvio, type Canal, type TipoRecordatorio } from "./reglas";

type Db = SupabaseClient<Database>;
type Fila = Database["public"]["Tables"]["reminders"]["Row"];

export type DepsRecordatorios = {
  db: Db;
  config: WhatsAppConfig;
  correo: CorreoConfig | null;
  enviar?: Enviar;
  enviarCorreo?: (c: Correo) => Promise<string | null>;
  ahora?: () => Date;
};

export type ResumenRecordatorios = { programados: number; enviados: number; omitidos: number; fallidos: number; casos: number };

const TIPOS: TipoRecordatorio[] = ["dos_dias", "mismo_dia"];
const DIAS_VENTANA = 4;
const MAX_ENVIOS_POR_PASADA = 25;
// Los omitidos no cuentan como envíos: un atraso de recordatorios vencidos no debe frenar a los vigentes.
const MAX_REVISADOS_POR_PASADA = 500;
const TOMADO_SIN_TERMINAR_MS = 15 * 60_000;

export function recordatoriosActivos(env: Record<string, string | undefined> = process.env): boolean {
  return env.RECORDATORIOS_ENABLED === "1";
}

const fallar = (que: string): never => {
  throw new Error(`Recordatorios: ${que}`);
};

async function programar(db: Db, conCorreo: boolean, ahora: Date): Promise<number> {
  const citas = await citasParaRecordar(db, ahora, new Date(ahora.getTime() + DIAS_VENTANA * 86_400_000));
  if (citas.length === 0) return 0;
  const { data, error } = await db.from("reminders").select("*").in("appointment_id", citas.map((c) => c.id));
  if (error) fallar("no se pudieron leer");
  const existentes = new Map((data ?? []).map((r) => [`${r.appointment_id}:${r.channel}:${r.kind}`, r]));
  const nuevos: Database["public"]["Tables"]["reminders"]["Insert"][] = [];
  let programados = 0;

  for (const cita of citas) {
    const canales: Canal[] = conCorreo && cita.correo ? ["whatsapp", "email"] : ["whatsapp"];
    for (const channel of canales) {
      for (const kind of TIPOS) {
        const envio = horaDeEnvio(kind, cita.inicio);
        const previo = existentes.get(`${cita.id}:${channel}:${kind}`);
        if (!previo) {
          // Una cita agendada después de la hora de envío no necesita ese recordatorio.
          if (cita.creada > envio || ahora >= venceEnvio(kind, cita.inicio)) continue;
          nuevos.push({
            appointment_id: cita.id,
            channel,
            kind,
            scheduled_for: envio.toISOString(),
            cita_at: cita.inicio.toISOString(),
          });
        } else if (previo.cita_at && new Date(previo.cita_at).getTime() !== cita.inicio.getTime()) {
          // La cita se movió: el recordatorio anterior ya no vale para la hora nueva.
          // Si la hora de envío ya pasó pero aún sirve, sale en esta pasada con la hora nueva.
          const vigente = ahora < venceEnvio(kind, cita.inicio);
          const { error: e } = await db
            .from("reminders")
            .update({
              cita_at: cita.inicio.toISOString(),
              scheduled_for: envio.toISOString(),
              status: vigente ? "pendiente" : "omitido",
              claimed_at: null,
              sent_at: null,
              provider_message_id: null,
              no_reply_checked_at: null,
              error: vigente ? null : "La cita se movió y ya pasó la hora útil de envío",
            })
            .eq("id", previo.id)
            .eq("cita_at", previo.cita_at);
          if (e) fallar("no se pudo reprogramar");
          if (vigente) programados++;
        }
      }
    }
  }
  if (nuevos.length > 0) {
    const { error: e } = await db
      .from("reminders")
      .upsert(nuevos, { onConflict: "appointment_id,channel,kind", ignoreDuplicates: true });
    if (e) fallar("no se pudieron programar");
  }
  return programados + nuevos.length;
}

function motivoParaOmitir(r: Fila, cita: CitaParaAviso | null, config: WhatsAppConfig, ahora: Date): string | null {
  if (!cita || !cita.activa) return "La cita ya no está activa";
  if (r.cita_at && new Date(r.cita_at).getTime() !== cita.inicio.getTime()) return "La cita se movió";
  if (ahora >= venceEnvio(r.kind, cita.inicio)) return "Pasó la hora útil de envío";
  // Misma barrera del bot para los dos canales: antes del piloto, solo teléfonos de prueba.
  if (!puedeResponder(config, cita.telefono)) return "Fuera de la lista de prueba";
  if (r.channel === "email" && !cita.correo) return "El paciente ya no tiene correo";
  return null;
}

async function enviarVencidos(deps: DepsRecordatorios, ahora: Date, resumen: ResumenRecordatorios): Promise<void> {
  const { db, config } = deps;
  const enviarWa: Enviar = deps.enviar ?? ((tel, s) => enviarMensaje(config, tel, s));
  const cerrar = async (id: string, cambios: Database["public"]["Tables"]["reminders"]["Update"]) => {
    const { error } = await db.from("reminders").update(cambios).eq("id", id);
    if (error) fallar("no se pudo guardar el resultado");
  };

  // Quedaron tomados por una ejecución que murió: no se sabe si salieron, así que no se reenvían.
  const { error: eViejos } = await db
    .from("reminders")
    .update({ status: "fallido", error: "Envío interrumpido" })
    .eq("status", "pendiente")
    .lt("claimed_at", new Date(ahora.getTime() - TOMADO_SIN_TERMINAR_MS).toISOString());
  if (eViejos) fallar("no se pudieron cerrar los interrumpidos");

  let envios = 0;
  for (let i = 0; i < MAX_REVISADOS_POR_PASADA && envios < MAX_ENVIOS_POR_PASADA; i++) {
    const { data, error } = await db.rpc("reclamar_recordatorio", { p_ahora: ahora.toISOString() });
    if (error) fallar("no se pudo tomar el siguiente");
    const r = data?.[0];
    if (!r) return;
    const cita = await citaParaAviso(db, r.appointment_id);
    const omitir = motivoParaOmitir(r, cita, config, ahora);
    if (omitir || !cita) {
      await cerrar(r.id, { status: "omitido", error: omitir });
      resumen.omitidos++;
      continue;
    }

    envios++;
    const cuando = etiquetaCuando(cita.inicio);
    let idProveedor: string | null;
    try {
      if (r.channel === "whatsapp") {
        const plantilla = (r.kind === "dos_dias" ? plantillaDosDias : plantillaMismoDia)(cita.id, cita.nombre, cuando);
        idProveedor = await enviarWa(cita.telefono, plantilla);
        await registrarPlantilla(db, cita.telefono, cita.pacienteId, idProveedor, plantilla).catch(() => {
          console.error("recordatorios: se envió pero no quedó en el historial");
        });
      } else {
        const correo: Correo = {
          para: cita.correo as string,
          ...correoRecordatorio(cita.nombre, cuando),
          claveIdempotencia: `recordatorio/${r.id}/${cita.inicio.getTime()}`,
        };
        const correoConfig = deps.correo;
        if (deps.enviarCorreo) idProveedor = await deps.enviarCorreo(correo);
        else if (correoConfig) idProveedor = await enviarCorreo(correoConfig, correo);
        else throw new Error("Correo sin configurar");
      }
    } catch (e) {
      // Los errores de los clientes solo llevan el código, nunca datos del paciente.
      await cerrar(r.id, { status: "fallido", error: e instanceof Error ? e.message.slice(0, 200) : "Error de envío" });
      resumen.fallidos++;
      continue;
    }
    await cerrar(r.id, { status: "enviado", sent_at: ahora.toISOString(), provider_message_id: idProveedor });
    resumen.enviados++;
  }
}

// Pedido del doctor (2026-11-26): si el paciente no responde, la secretaria lo llama.
async function revisarSinRespuesta(deps: DepsRecordatorios, ahora: Date): Promise<number> {
  const { db, config } = deps;
  const limite = new Date(ahora.getTime() - HORAS_SIN_RESPUESTA * 3_600_000).toISOString();
  const { data, error } = await db
    .from("reminders")
    .select("id, appointment_id")
    .eq("kind", "dos_dias")
    .eq("channel", "whatsapp")
    .is("no_reply_checked_at", null)
    .or(`and(status.eq.enviado,sent_at.lte.${limite}),status.eq.fallido`);
  if (error) fallar("no se pudo revisar quién no respondió");

  let casos = 0;
  for (const r of data ?? []) {
    const { data: tomado, error: eToma } = await db
      .from("reminders")
      .update({ no_reply_checked_at: ahora.toISOString() })
      .eq("id", r.id)
      .is("no_reply_checked_at", null)
      .select("id");
    if (eToma) fallar("no se pudo marcar la revisión");
    if (!tomado?.length) continue;
    try {
      const cita = await citaParaAviso(db, r.appointment_id);
      if (!cita || cita.estado !== "programada" || cita.inicio <= ahora) continue;
      await abrirCasoDeTelefono(
        { db, config, enviar: deps.enviar },
        cita.telefono,
        cita.pacienteId,
        motivoSinRespuesta(cita.nombre, etiquetaCuando(cita.inicio)),
      );
      casos++;
    } catch {
      // Se reintenta en la próxima pasada.
      await db.from("reminders").update({ no_reply_checked_at: null }).eq("id", r.id);
      console.error("recordatorios: no se pudo abrir un caso sin respuesta");
    }
  }
  return casos;
}

export async function ejecutarRecordatorios(deps: DepsRecordatorios): Promise<ResumenRecordatorios> {
  const ahora = (deps.ahora ?? (() => new Date()))();
  const resumen: ResumenRecordatorios = { programados: 0, enviados: 0, omitidos: 0, fallidos: 0, casos: 0 };
  resumen.programados = await programar(deps.db, !!deps.correo || !!deps.enviarCorreo, ahora);
  await enviarVencidos(deps, ahora, resumen);
  resumen.casos = await revisarSinRespuesta(deps, ahora);
  return resumen;
}
