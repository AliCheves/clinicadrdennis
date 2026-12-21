// Avisos push de Google Calendar (google-calendar-sync § Interfaz). Google no manda el cambio:
// solo avisa que hubo uno, y aquí se dispara la sincronización incremental.

import { after } from "next/server";
import { cronSecret } from "@/lib/cron";
import { createServiceSupabase, getServiceConfig } from "@/lib/supabase/servicio";
import { sincronizarCalendario } from "@/modules/agenda";
import { avisoValido, calendarioDisponible, leerEstadoSync } from "@/modules/sync";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const cal = calendarioDisponible();
  const secreto = cronSecret();
  if (!cal || !secreto || !getServiceConfig()) return new Response("Not found", { status: 404 });
  if (!avisoValido(request.headers.get("x-goog-channel-token"), secreto)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const canal = request.headers.get("x-goog-channel-id");
  const estadoRecurso = request.headers.get("x-goog-resource-state");
  after(async () => {
    const db = createServiceSupabase();
    try {
      const estado = await leerEstadoSync(db, cal.calendarId);
      if (estado.canalId && canal !== estado.canalId) return; // canal viejo
      if (estadoRecurso === "sync") return; // aviso inicial del canal, sin cambios
      await sincronizarCalendario(db, cal);
    } catch (e) {
      console.error("calendar: falló la sincronización por aviso", e instanceof Error ? e.name : "error");
    }
  });
  return new Response(null, { status: 200 });
}
