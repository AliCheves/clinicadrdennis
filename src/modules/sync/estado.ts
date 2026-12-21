// Estado de la sincronización (tabla `calendar_sync_state`, propia de este módulo) y canal de avisos push.

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarClient } from "@/lib/google";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

export type EstadoSync = {
  syncToken: string | null;
  canalId: string | null;
  canalVence: Date | null;
  ultimaSync: Date | null;
};

export async function leerEstadoSync(db: Db, calendarId: string): Promise<EstadoSync> {
  const { data, error } = await db.from("calendar_sync_state").select("*").eq("calendar_id", calendarId).maybeSingle();
  if (error) throw new Error("No se pudo leer el estado de la sincronización");
  return {
    syncToken: data?.sync_token ?? null,
    canalId: data?.channel_id ?? null,
    canalVence: data?.channel_expires_at ? new Date(data.channel_expires_at) : null,
    ultimaSync: data?.last_synced_at ? new Date(data.last_synced_at) : null,
  };
}

export async function guardarSyncToken(db: Db, calendarId: string, syncToken: string | null): Promise<void> {
  const { error } = await db
    .from("calendar_sync_state")
    .upsert({ calendar_id: calendarId, sync_token: syncToken, last_synced_at: new Date().toISOString() });
  if (error) throw new Error("No se pudo guardar el estado de la sincronización");
}

// Token del canal derivado de CRON_SECRET: Google lo devuelve en X-Goog-Channel-Token.
export function tokenDeCanal(secreto: string): string {
  return createHmac("sha256", secreto).update("google-calendar-canal").digest("hex");
}

export function avisoValido(tokenRecibido: string | null, secreto: string): boolean {
  if (!tokenRecibido || !secreto) return false;
  const a = Buffer.from(tokenRecibido);
  const b = Buffer.from(tokenDeCanal(secreto));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Abre un canal nuevo si no hay o si vence en menos de 2 días.
export async function renovarCanal(
  db: Db,
  cal: CalendarClient,
  direccion: string,
  secreto: string,
  ahora: Date = new Date(),
): Promise<{ renovado: boolean; vence: Date | null }> {
  const estado = await leerEstadoSync(db, cal.calendarId);
  if (estado.canalId && estado.canalVence && estado.canalVence.getTime() - ahora.getTime() > 2 * 86_400_000) {
    return { renovado: false, vence: estado.canalVence };
  }
  const canalId = randomUUID();
  const { vence } = await cal.vigilar(canalId, direccion, tokenDeCanal(secreto));
  const { error } = await db.from("calendar_sync_state").upsert({
    calendar_id: cal.calendarId,
    channel_id: canalId,
    channel_expires_at: vence ? vence.toISOString() : null,
  });
  if (error) throw new Error("No se pudo guardar el canal de avisos");
  return { renovado: true, vence };
}
