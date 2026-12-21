// Sesión y rol del personal, verificados en el servidor en cada página y acción (ADR-0010).

import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createServerSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Database } from "@/types/database";

export type StaffRole = Database["public"]["Enums"]["staff_role"];

export type Staff = {
  authUserId: string;
  staffId: string;
  fullName: string;
  role: StaffRole;
};

// getUser() valida el token con Supabase Auth; nunca se confía solo en la cookie.
export async function getStaff(): Promise<Staff | null> {
  // El panel siempre se arma por petición: sin esto, el cliente de Auth lee la hora durante el prerender.
  await connection();
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const { data } = await supabase
    .from("staff_users")
    .select("id, full_name, role, active")
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (!data || !data.active) return null;

  return { authUserId: auth.user.id, staffId: data.id, fullName: data.full_name, role: data.role };
}

export async function requireStaff(roles?: StaffRole[]): Promise<Staff> {
  // Sin Supabase (por ejemplo, el despliegue de la landing) el panel no existe: 404 (decisión D5).
  if (!isSupabaseConfigured()) notFound();
  const staff = await getStaff();
  if (!staff) redirect("/login");
  if (roles && !roles.includes(staff.role)) redirect(homeFor(staff.role));
  return staff;
}

export function homeFor(role: StaffRole): string {
  return role === "doctor" ? "/panel/semana" : "/panel/agenda";
}
