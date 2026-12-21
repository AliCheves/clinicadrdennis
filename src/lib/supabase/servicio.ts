// Cliente con la clave de servicio, para tareas del servidor sin sesión: webhook de WhatsApp y cron.
// Salta RLS, así que solo se usa en esas rutas y nunca en el panel (fase-0-5-auditoria §2, ADR-0010).

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export function getServiceConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && serviceKey ? { url, serviceKey } : null;
}

export function createServiceSupabase() {
  const config = getServiceConfig();
  if (!config) throw new Error("Supabase (servicio) no está configurado");
  return createClient<Database>(config.url, config.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type ServiceSupabase = ReturnType<typeof createServiceSupabase>;
