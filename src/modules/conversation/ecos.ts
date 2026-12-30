// Coexistencia (ADR-0015, ADR-0018): la secretaria contesta desde la app de WhatsApp Business y Meta
// manda un eco. El mensaje queda en el historial del panel y el bot se pausa en esa conversación.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Eco } from "@/lib/whatsapp";
import { pacientesPorTelefono } from "@/modules/patients";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

// Con la secretaria callada este tiempo y sin casos abiertos, el bot vuelve a contestar.
export const HORAS_DE_PAUSA = 24;

export async function procesarEco(db: Db, eco: Eco): Promise<"registrado" | "duplicado"> {
  if (eco.tipo !== "mensaje") {
    // Un texto que no se copió al llegar tampoco se copia al editarse.
    const { error } = await db
      .from("messages")
      .update({ body: eco.tipo === "edicion" ? (eco.texto?.slice(0, 4096) ?? null) : null })
      .eq("wa_message_id", eco.waMessageId)
      .eq("from_app", true)
      .not("body", "is", null);
    if (error) throw new Error("No se pudo actualizar el mensaje");
    return "registrado";
  }

  const telefono = `+${eco.telefono}`;
  const { data: conv, error: eConv } = await db
    .from("conversations")
    .upsert({ wa_phone: telefono }, { onConflict: "wa_phone", ignoreDuplicates: false })
    .select("id, last_inbound_at, paused_at")
    .single();
  if (eConv || !conv) throw new Error("No se pudo abrir la conversación");

  // El celular también se usa para escribir a otras personas: si no es paciente ni ha escrito al
  // consultorio, no se copia el texto.
  const conocido = conv.last_inbound_at !== null || (await pacientesPorTelefono(db, telefono)).length > 0;
  const { error: eMsg } = await db.from("messages").insert({
    conversation_id: conv.id,
    direction: "out",
    wa_message_id: eco.waMessageId,
    kind: eco.texto === null ? "otro" : "texto",
    body: conocido ? (eco.texto?.slice(0, 4096) ?? null) : null,
    from_app: true,
    created_at: eco.instante.toISOString(),
  });
  if (eMsg) {
    if (eMsg.code === "23505") return "duplicado";
    throw new Error("No se pudo registrar el mensaje");
  }

  // Un eco atrasado no acorta una pausa más reciente.
  const desde = Math.max(eco.instante.getTime(), conv.paused_at ? new Date(conv.paused_at).getTime() : 0);
  const { error: ePausa } = await db
    .from("conversations")
    .update({ needs_human: true, paused_at: new Date(desde).toISOString() })
    .eq("id", conv.id);
  if (ePausa) throw new Error("No se pudo pausar la conversación");
  return "registrado";
}

export async function pausaVencida(db: Db, conversacionId: string, pausadaDesde: string | null, ahora: Date): Promise<boolean> {
  if (!pausadaDesde || ahora.getTime() - new Date(pausadaDesde).getTime() < HORAS_DE_PAUSA * 3_600_000) return false;
  const { data, error } = await db
    .from("handoff_requests")
    .select("id")
    .eq("conversation_id", conversacionId)
    .neq("status", "resuelto")
    .limit(1);
  return !error && data.length === 0;
}
