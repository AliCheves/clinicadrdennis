// Bandeja de la secretaria (ADR-0011 opción C; ADR-0015 la mantiene como base). La secretaria
// responde desde el panel con su sesión (RLS aplica) y el bot queda en pausa en esa conversación.

import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarMensaje, type WhatsAppConfig } from "@/lib/whatsapp";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

export const VENTANA_HORAS = 24;

export function ventanaAbierta(ultimoEntrante: string | null, ahora: Date = new Date()): boolean {
  if (!ultimoEntrante) return false;
  return ahora.getTime() - new Date(ultimoEntrante).getTime() < VENTANA_HORAS * 3_600_000;
}

export type ResultadoRespuesta =
  | { ok: true }
  | { ok: false; motivo: "vacio" | "ventana_cerrada" | "sin_whatsapp" | "no_encontrada" | "error_envio" | "error" };

export async function responderComoPersonal(
  db: Db,
  config: WhatsAppConfig | null,
  conversacionId: string,
  staffId: string,
  texto: string,
  ahora: Date = new Date(),
): Promise<ResultadoRespuesta> {
  const limpio = texto.trim();
  if (!limpio) return { ok: false, motivo: "vacio" };
  if (!config) return { ok: false, motivo: "sin_whatsapp" };
  const { data: conv, error } = await db
    .from("conversations")
    .select("id, wa_phone, last_inbound_at")
    .eq("id", conversacionId)
    .maybeSingle();
  if (error) return { ok: false, motivo: "error" };
  if (!conv) return { ok: false, motivo: "no_encontrada" };
  // Fuera de la ventana de 24 horas Meta solo acepta plantillas aprobadas (Fase 2).
  if (!ventanaAbierta(conv.last_inbound_at, ahora)) return { ok: false, motivo: "ventana_cerrada" };

  let waId: string | null;
  try {
    waId = await enviarMensaje(config, conv.wa_phone, { tipo: "texto", texto: limpio.slice(0, 4096) });
  } catch {
    return { ok: false, motivo: "error_envio" };
  }
  await db.from("messages").insert({
    conversation_id: conv.id,
    direction: "out",
    wa_message_id: waId,
    kind: "texto",
    body: limpio,
    sent_by: staffId,
  });
  // El bot no responde mientras la secretaria tiene la conversación.
  await db.from("conversations").update({ needs_human: true, paused_at: ahora.toISOString() }).eq("id", conv.id);
  return { ok: true };
}

// "Devolver al bot": quita la pausa, reinicia el flujo y resuelve los casos abiertos de la conversación.
export async function devolverAlBot(db: Db, conversacionId: string, ahora: Date = new Date()): Promise<boolean> {
  const { error } = await db
    .from("conversations")
    .update({ needs_human: false, paused_at: null, state: "menu", context: {} })
    .eq("id", conversacionId);
  if (error) return false;
  const { error: e2 } = await db
    .from("handoff_requests")
    .update({ status: "resuelto", resolved_at: ahora.toISOString() })
    .eq("conversation_id", conversacionId)
    .neq("status", "resuelto");
  return !e2;
}
