"use server";

import { redirect } from "next/navigation";
import { panel } from "@/config/content/panel";
import { getSesion, homeFor } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase";

export type EstadoInscripcion = { error: string | null; qr: string | null; clave: string | null };
export type EstadoCodigo = { error: string | null };

export async function empezarInscripcion(): Promise<EstadoInscripcion> {
  const fallo = { error: panel.dosPasos.errorInscribir, qr: null, clave: null };
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const factores = auth.user.factors ?? [];
  if (factores.some((f) => f.status === "verified")) redirect("/login/verificar");
  // Intentos anteriores que no se terminaron.
  for (const f of factores) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: panel.titulo });
  if (error) return fallo;
  return { error: null, qr: data.totp.qr_code, clave: data.totp.secret };
}

export async function verificarCodigo(_prev: EstadoCodigo, form: FormData): Promise<EstadoCodigo> {
  const code = String(form.get("codigo") ?? "").replace(/\s/g, "");
  const invalido = { error: panel.dosPasos.errorCodigo };
  if (!/^\d{6}$/.test(code)) return invalido;
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const totp = (auth.user.factors ?? []).filter((f) => f.factor_type === "totp");
  const factor = totp.find((f) => f.status === "verified") ?? totp[0];
  if (!factor) redirect("/login/verificar");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return invalido;

  const sesion = await getSesion();
  if (sesion.estado === "ok") redirect(homeFor(sesion.staff.role));
  await supabase.auth.signOut();
  redirect("/login");
}

export async function usarOtraCuenta() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}
