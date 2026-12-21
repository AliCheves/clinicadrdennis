// Alta de pacientes desde el bot y búsqueda por teléfono. Solo este módulo escribe el DUI:
// se cifra aquí, en el servidor, y nunca pasa por logs ni por `messages.body` (fase-1-auditoria §3).

import type { SupabaseClient } from "@supabase/supabase-js";
import { DuiError, encryptDui, hashDui, loadDuiKeys, normalizeDui, toPgBytea } from "@/lib/crypto";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

export type PacienteDeTelefono = { id: string; nombre: string; correo: string | null };

export type NuevoPaciente = {
  nombre: string;
  telefono: string; // E.164 con "+"
  nacimiento: string; // AAAA-MM-DD
  dui: string | null; // null: el paciente no tiene DUI (por ejemplo, menores)
  correo: string | null;
  versionConsentimiento: string;
  consentimientoEn: Date;
};

export type ResultadoAlta = { ok: true; id: string } | { ok: false; motivo: "dui_duplicado" | "error" };

export async function pacientesPorTelefono(db: Db, telefonoE164: string): Promise<PacienteDeTelefono[]> {
  const { data, error } = await db
    .from("patients")
    .select("id, full_name, email")
    .eq("phone_e164", telefonoE164)
    .order("created_at");
  if (error) throw new Error("No se pudieron leer los pacientes del teléfono");
  return data.map((p) => ({ id: p.id, nombre: p.full_name, correo: p.email }));
}

export async function registrarPaciente(db: Db, nuevo: NuevoPaciente): Promise<ResultadoAlta> {
  let cifrado: { dui_encrypted: string; dui_hash: string } | { dui_encrypted: null; dui_hash: null } = {
    dui_encrypted: null,
    dui_hash: null,
  };
  if (nuevo.dui) {
    const claves = loadDuiKeys();
    cifrado = { dui_encrypted: toPgBytea(encryptDui(nuevo.dui, claves)), dui_hash: toPgBytea(hashDui(nuevo.dui, claves)) };
  }
  const { data, error } = await db
    .from("patients")
    .insert({
      full_name: nuevo.nombre,
      phone_e164: nuevo.telefono,
      birth_date: nuevo.nacimiento,
      email: nuevo.correo,
      ...cifrado,
      consent_at: nuevo.consentimientoEn.toISOString(),
      consent_text_version: nuevo.versionConsentimiento,
      source: "bot",
    })
    .select("id")
    .single();
  if (error) {
    // 23505: el DUI ya existe. No se vincula al paciente existente: alguien podría escribir el DUI
    // de otra persona. La secretaria lo revisa (fase-1-auditoria §3).
    if (error.code === "23505") return { ok: false, motivo: "dui_duplicado" };
    return { ok: false, motivo: "error" };
  }
  return { ok: true, id: data.id };
}

// --- Validaciones de lo que escribe el paciente (puras) ---

export function validarNombre(texto: string): string | null {
  const limpio = texto.normalize("NFC").replace(/\s+/g, " ").trim();
  if (limpio.length < 5 || limpio.length > 80) return null;
  if (!/^[\p{L}][\p{L} .'-]+$/u.test(limpio)) return null;
  if (!limpio.includes(" ")) return null; // nombre y apellido
  return limpio;
}

// "15/03/1980", "15-3-1980" o "15.03.1980" → "1980-03-15". Edad entre 0 y 120 años.
export function validarNacimiento(texto: string, ahora: Date = new Date()): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(a, mes - 1, d));
  if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== d) return null;
  if (fecha.getTime() > ahora.getTime()) return null;
  if (ahora.getUTCFullYear() - a > 120) return null;
  return `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function validarDui(texto: string): string | null {
  try {
    return normalizeDui(texto.trim());
  } catch (e) {
    if (e instanceof DuiError) return null;
    throw e;
  }
}

export function validarCorreo(texto: string): string | null {
  const limpio = texto.trim().toLowerCase();
  if (limpio.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(limpio) ? limpio : null;
}
