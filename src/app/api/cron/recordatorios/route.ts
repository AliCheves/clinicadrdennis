// Recordatorios de citas, cada 5 minutos (ADR-0002, ADR-0012). Apagado hasta RECORDATORIOS_ENABLED=1.
import { cronAutorizado } from "@/lib/cron";
import { getCorreoConfig } from "@/lib/email";
import { createServiceSupabase, getServiceConfig } from "@/lib/supabase/servicio";
import { getWhatsAppConfig } from "@/lib/whatsapp";
import { ejecutarRecordatorios, recordatoriosActivos } from "@/modules/reminders";

export const maxDuration = 60;

export async function GET(request: Request) {
  if (!cronAutorizado(request)) return new Response("Unauthorized", { status: 401 });
  if (!recordatoriosActivos()) return Response.json({ ok: true, motivo: "apagado" });
  const config = getWhatsAppConfig();
  if (!config || !getServiceConfig()) return Response.json({ ok: false, motivo: "sin_configurar" }, { status: 503 });
  // Con el bot apagado nadie atendería los botones: no se envía nada y los pendientes esperan.
  if (!config.botActivo) return Response.json({ ok: true, motivo: "bot_apagado" });
  try {
    const resumen = await ejecutarRecordatorios({ db: createServiceSupabase(), config, correo: getCorreoConfig() });
    return Response.json({ ok: true, ...resumen });
  } catch (e) {
    console.error("cron: fallaron los recordatorios", e instanceof Error ? e.message : "error");
    return Response.json({ ok: false }, { status: 502 });
  }
}
