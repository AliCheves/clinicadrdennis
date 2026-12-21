// Respaldo de los avisos push: sincronización incremental cada 5 minutos (ADR-0002).
import { cronAutorizado } from "@/lib/cron";
import { createServiceSupabase, getServiceConfig } from "@/lib/supabase/servicio";
import { sincronizarCalendario } from "@/modules/agenda";
import { calendarioDisponible } from "@/modules/sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!cronAutorizado(request)) return new Response("Unauthorized", { status: 401 });
  const cal = calendarioDisponible();
  if (!cal || !getServiceConfig()) return Response.json({ ok: false, motivo: "sin_configurar" }, { status: 503 });
  try {
    const resumen = await sincronizarCalendario(createServiceSupabase(), cal);
    return Response.json({ ok: true, ...resumen });
  } catch (e) {
    console.error("cron: falló la sincronización", e instanceof Error ? e.name : "error");
    return Response.json({ ok: false }, { status: 502 });
  }
}
