// Abre o renueva el canal de avisos push de Google Calendar antes de que venza (ADR-0002).
import { cronAutorizado, cronSecret } from "@/lib/cron";
import { createServiceSupabase, getServiceConfig } from "@/lib/supabase/servicio";
import { calendarioDisponible, renovarCanal } from "@/modules/sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!cronAutorizado(request)) return new Response("Unauthorized", { status: 401 });
  const cal = calendarioDisponible();
  const secreto = cronSecret();
  if (!cal || !secreto || !getServiceConfig()) return Response.json({ ok: false, motivo: "sin_configurar" }, { status: 503 });
  const base = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  try {
    const r = await renovarCanal(createServiceSupabase(), cal, `${base.replace(/\/$/, "")}/api/google/notificaciones`, secreto);
    return Response.json({ ok: true, renovado: r.renovado, vence: r.vence?.toISOString() ?? null });
  } catch (e) {
    console.error("cron: no se pudo renovar el canal", e instanceof Error ? e.name : "error");
    return Response.json({ ok: false }, { status: 502 });
  }
}
