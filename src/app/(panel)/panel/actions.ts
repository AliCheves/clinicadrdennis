"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase";
import { panel } from "@/config/content/panel";
import { getWhatsAppConfig } from "@/lib/whatsapp";
import {
  ESTADOS_CASO,
  asignarCaso,
  cambiarEstadoCaso,
  devolverAlBot,
  responderComoPersonal,
  type EstadoCaso,
} from "@/modules/conversation";
import { revelarDui } from "@/modules/patients";

export async function cerrarSesion() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function actualizarCaso(form: FormData) {
  const staff = await requireStaff(["doctor", "secretaria"]);
  const id = String(form.get("id") ?? "");
  const accion = String(form.get("accion") ?? "");
  const supabase = await createServerSupabase();

  if (accion === "asignarme") {
    await asignarCaso(supabase, id, staff.staffId);
  } else if (ESTADOS_CASO.includes(accion as EstadoCaso)) {
    await cambiarEstadoCaso(supabase, id, accion as EstadoCaso);
  }
  revalidatePath("/panel/casos");
}

export type EstadoDui = { dui: string | null; error: string | null };

// Solo el doctor. La base verifica el rol de nuevo y registra la auditoría.
export async function verDui(_prev: EstadoDui, form: FormData): Promise<EstadoDui> {
  await requireStaff(["doctor"]);
  const id = String(form.get("pacienteId") ?? "");
  try {
    const supabase = await createServerSupabase();
    return { dui: await revelarDui(supabase, id), error: null };
  } catch {
    return { dui: null, error: "No se pudo obtener el DUI." };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type EstadoRespuesta = { error: string | null; enviado: number };

// Bandeja (fase-1-auditoria §6): responde con la sesión del usuario, así RLS aplica.
export async function responderConversacion(prev: EstadoRespuesta, form: FormData): Promise<EstadoRespuesta> {
  const staff = await requireStaff(["doctor", "secretaria"]);
  const id = String(form.get("conversacionId") ?? "");
  if (!UUID.test(id)) return { error: panel.conversaciones.errores.no_encontrada, enviado: prev.enviado };
  const supabase = await createServerSupabase();
  const r = await responderComoPersonal(supabase, getWhatsAppConfig(), id, staff.staffId, String(form.get("texto") ?? ""));
  if (!r.ok) return { error: panel.conversaciones.errores[r.motivo], enviado: prev.enviado };
  revalidatePath("/panel/conversaciones");
  return { error: null, enviado: prev.enviado + 1 };
}

export async function devolverConversacion(form: FormData) {
  await requireStaff(["doctor", "secretaria"]);
  const id = String(form.get("conversacionId") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createServerSupabase();
  await devolverAlBot(supabase, id);
  revalidatePath("/panel/conversaciones");
  revalidatePath("/panel/casos");
}
