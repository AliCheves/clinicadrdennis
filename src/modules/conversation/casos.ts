// Casos pendientes que abre el sistema, y el aviso a la secretaria (whatsapp-integration § Flujos, 4).

import type { SupabaseClient } from "@supabase/supabase-js";
import { motivoSinRespuesta } from "@/config/content/bot";
import { plantillaCaso } from "@/config/content/recordatorios";
import { enviarMensaje, puedeResponder, resumenDeSalida, type Salida, type WhatsAppConfig } from "@/lib/whatsapp";
import { citaParaAviso, etiquetaCuando } from "@/modules/agenda";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;
type DepsCaso = {
  db: Db;
  config: WhatsAppConfig;
  enviar?: (telefono: string, salida: Salida) => Promise<string | null>;
};

// El caso ya está en el panel: si el aviso falla, no se pierde nada.
async function avisarSecretaria({ db, config, enviar }: DepsCaso, motivo: string): Promise<void> {
  const { data } = await db
    .from("staff_users")
    .select("phone_e164")
    .eq("role", "secretaria")
    .eq("active", true)
    .not("phone_e164", "is", null);
  for (const { phone_e164: telefono } of data ?? []) {
    if (!telefono || !puedeResponder(config, telefono)) continue;
    try {
      const salida = plantillaCaso(motivo);
      await (enviar ? enviar(telefono, salida) : enviarMensaje(config, telefono, salida));
    } catch {
      console.error("casos: no se pudo avisar a la secretaria");
    }
  }
}

// Un caso abierto por conversación; con `porMotivo`, uno por motivo (varias citas del mismo teléfono).
export async function abrirCaso(deps: DepsCaso, conversacionId: string, motivo: string, porMotivo = false): Promise<void> {
  const { db } = deps;
  let abiertos = db.from("handoff_requests").select("id").eq("conversation_id", conversacionId).neq("status", "resuelto");
  if (porMotivo) abiertos = abiertos.eq("reason", motivo);
  const { data: abierto } = await abiertos.limit(1).maybeSingle();
  if (abierto) return;
  const { error } = await db.from("handoff_requests").insert({ conversation_id: conversacionId, reason: motivo });
  if (error) throw new Error("No se pudo abrir el caso");
  await avisarSecretaria(deps, motivo);
}

// La conversación puede no existir: el paciente quizá nunca escribió (cita hecha a mano).
async function conversacionDe(db: Db, telefono: string, pacienteId: string): Promise<string> {
  const { error } = await db
    .from("conversations")
    .upsert({ wa_phone: telefono, patient_id: pacienteId }, { onConflict: "wa_phone", ignoreDuplicates: true });
  const { data } = await db.from("conversations").select("id").eq("wa_phone", telefono).maybeSingle();
  if (error || !data) throw new Error("No se pudo abrir la conversación");
  return data.id;
}

export async function abrirCasoDeTelefono(deps: DepsCaso, telefono: string, pacienteId: string, motivo: string): Promise<void> {
  await abrirCaso(deps, await conversacionDe(deps.db, telefono, pacienteId), motivo, true);
}

// Deja la plantilla enviada en el historial que ve la secretaria.
export async function registrarPlantilla(
  db: Db,
  telefono: string,
  pacienteId: string,
  waMessageId: string | null,
  salida: Salida,
): Promise<void> {
  const { error } = await db.from("messages").insert({
    conversation_id: await conversacionDe(db, telefono, pacienteId),
    direction: "out",
    wa_message_id: waMessageId,
    kind: "plantilla",
    body: resumenDeSalida(salida),
  });
  if (error) throw new Error("No se pudo registrar la plantilla");
}

// El paciente respondió tarde: la secretaria ya no tiene que llamarlo por esa cita.
export async function resolverSinRespuesta(db: Db, conversacionId: string, citaId: string): Promise<void> {
  const cita = await citaParaAviso(db, citaId);
  if (!cita) return;
  await db
    .from("handoff_requests")
    .update({ status: "resuelto", resolved_at: new Date().toISOString(), resolution_note: "El paciente respondió por WhatsApp" })
    .eq("conversation_id", conversacionId)
    .eq("reason", motivoSinRespuesta(cita.nombre, etiquetaCuando(cita.inicio)))
    .neq("status", "resuelto");
}
