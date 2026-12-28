// Segundo paso del login con una aplicación de códigos (TOTP de Supabase Auth).
// Obligatorio fuera de local. En local es opcional, para la demostración con datos ficticios (D2 de la Fase 0.5).

import { getSupabaseConfig, isLocalSupabaseUrl, type ServerSupabase } from "@/lib/supabase";

export function faltaSegundoPaso(p: { local: boolean; actual: string | null; siguiente: string | null }): boolean {
  if (p.actual === "aal2") return false;
  return !p.local || p.siguiente === "aal2";
}

// Se llama después de getUser(), que ya validó con Supabase el token del que sale el nivel.
export async function segundoPasoPendiente(supabase: ServerSupabase): Promise<boolean> {
  const config = getSupabaseConfig();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return faltaSegundoPaso({
    local: config ? isLocalSupabaseUrl(config.url) : false,
    actual: data?.currentLevel ?? null,
    siguiente: data?.nextLevel ?? null,
  });
}
