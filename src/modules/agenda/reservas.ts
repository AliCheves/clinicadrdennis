// Reservas del bot y cambios que llegan de Google Calendar. Solo `agenda` escribe en `appointments`
// (modules-overview). Recibe el cliente de servicio: lo usan el webhook y el cron, no el panel.

import type { SupabaseClient } from "@supabase/supabase-js";
import { pacientesPorTelefono } from "@/modules/patients";
import {
  armarTitulo,
  guardarSyncToken,
  leerCambios,
  leerEstadoSync,
  ocupacionDeCalendario,
  type CalendarClient,
  type CambioDeCalendario,
  type TipoDeTitulo,
} from "@/modules/sync";
import type { Database } from "@/types/database";
import { diasConHorasLibres, horaSigueLibre, type DiaLibre, type Intervalo } from "./disponibilidad";
import { DIAS_ADELANTE } from "./reglas";
import { instanteLocal } from "./time";

type Db = SupabaseClient<Database>;
type Enums = Database["public"]["Enums"];

export class CalendarioNoConfigurado extends Error {
  constructor() {
    super("Google Calendar no está configurado");
    this.name = "CalendarioNoConfigurado";
  }
}

export type TipoDeCita = { id: number; codigo: TipoDeTitulo; nombre: string; duracionMin: number };

export async function tiposDeCita(db: Db): Promise<TipoDeCita[]> {
  const { data, error } = await db
    .from("appointment_types")
    .select("id, code, name, duration_min")
    .eq("active", true)
    .order("id");
  if (error) throw new Error("No se pudieron leer los tipos de cita");
  return data
    .filter((t) => t.code === "primera_vez" || t.code === "control")
    .map((t) => ({ id: t.id, codigo: t.code as TipoDeTitulo, nombre: t.name, duracionMin: t.duration_min }));
}

async function ocupacionEnBase(db: Db, desde: Date, hasta: Date): Promise<{ ocupado: Intervalo[]; extras: Intervalo[] }> {
  const [citas, excepciones] = await Promise.all([
    db
      .from("appointments")
      .select("starts_at, ends_at")
      .in("status", ["programada", "confirmada"])
      .lt("starts_at", hasta.toISOString())
      .gt("ends_at", desde.toISOString()),
    db
      .from("availability_exceptions")
      .select("starts_at, ends_at, kind")
      .lt("starts_at", hasta.toISOString())
      .gt("ends_at", desde.toISOString()),
  ]);
  if (citas.error || excepciones.error) throw new Error("No se pudo leer la ocupación");
  const intervalo = (r: { starts_at: string; ends_at: string }) => ({ inicio: new Date(r.starts_at), fin: new Date(r.ends_at) });
  return {
    ocupado: [...citas.data.map(intervalo), ...excepciones.data.filter((e) => e.kind === "bloqueo").map(intervalo)],
    extras: excepciones.data.filter((e) => e.kind === "extra").map(intervalo),
  };
}

function exigirCalendario(cal: CalendarClient | null): void {
  // En producción el bot no agenda sin ver la agenda real (ADR-0003). En local se permite sin Calendar.
  if (!cal && process.env.NODE_ENV === "production") throw new CalendarioNoConfigurado();
}

export async function horasLibresParaBot(
  db: Db,
  cal: CalendarClient | null,
  duracionMin: number,
  ahora: Date = new Date(),
): Promise<DiaLibre[]> {
  exigirCalendario(cal);
  const desde = ahora;
  const hasta = new Date(ahora.getTime() + (DIAS_ADELANTE + 1) * 86_400_000);
  const { data: reglas, error } = await db.from("availability_rules").select("*");
  if (error) throw new Error("No se pudo leer el horario");
  const [base, calendario] = await Promise.all([
    ocupacionEnBase(db, desde, hasta),
    cal ? ocupacionDeCalendario(cal, desde, hasta) : Promise.resolve([]),
  ]);
  return diasConHorasLibres({
    reglas,
    ocupado: [...base.ocupado, ...calendario],
    extras: base.extras,
    duracionMin,
    ahora,
  });
}

export type ReservaBot = {
  pacienteId: string;
  nombre: string;
  telefono: string; // E.164
  tipo: TipoDeCita;
  inicio: Date;
};

export type ResultadoReserva = { ok: true; citaId: string } | { ok: false; motivo: "ocupada" | "error" };

async function anularCita(db: Db, citaId: string, motivo: string): Promise<void> {
  await db
    .from("appointments")
    .update({ status: "cancelada", cancelled_at: new Date().toISOString(), cancel_reason: motivo })
    .eq("id", citaId);
}

// Reserva del bot (fase-1-auditoria §4): bloqueo en base → segunda revisión en Calendar → evento.
export async function reservarParaBot(db: Db, cal: CalendarClient | null, r: ReservaBot): Promise<ResultadoReserva> {
  exigirCalendario(cal);
  const fin = new Date(r.inicio.getTime() + r.tipo.duracionMin * 60_000);
  const { data: citaId, error } = await db.rpc("reservar_cita_bot", {
    p_patient_id: r.pacienteId,
    p_type_id: r.tipo.id,
    p_starts_at: r.inicio.toISOString(),
    p_ends_at: fin.toISOString(),
  });
  if (error) return { ok: false, motivo: "error" };
  if (!citaId) return { ok: false, motivo: "ocupada" };
  if (!cal) return { ok: true, citaId };

  try {
    const ocupado = await ocupacionDeCalendario(cal, r.inicio, fin);
    if (!horaSigueLibre({ inicio: r.inicio, fin }, ocupado)) {
      await anularCita(db, citaId, "La hora se ocupó en Calendar antes de confirmar");
      return { ok: false, motivo: "ocupada" };
    }
    const titulo = armarTitulo(r.nombre, r.telefono, r.tipo.codigo);
    const evento = await cal.crearEvento({ titulo, inicio: r.inicio, fin, appointmentId: citaId });
    await db
      .from("appointments")
      .update({ google_event_id: evento.id, google_etag: evento.etag, calendar_title: titulo })
      .eq("id", citaId);
    return { ok: true, citaId };
  } catch {
    await anularCita(db, citaId, "No se pudo crear el evento en Calendar");
    return { ok: false, motivo: "error" };
  }
}

export type CitaProxima = {
  id: string;
  pacienteId: string;
  paciente: string;
  inicio: Date;
  fin: Date;
  tipo: string | null;
  tipoId: number | null;
  estado: Enums["appointment_status"];
};

export async function proximasCitas(db: Db, pacienteIds: string[], ahora: Date = new Date()): Promise<CitaProxima[]> {
  if (pacienteIds.length === 0) return [];
  const { data, error } = await db
    .from("appointments")
    .select("id, patient_id, starts_at, ends_at, status, type_id, patients(full_name), appointment_types(name)")
    .in("patient_id", pacienteIds)
    .in("status", ["programada", "confirmada"])
    .gte("starts_at", ahora.toISOString())
    .order("starts_at");
  if (error) throw new Error("No se pudieron leer las próximas citas");
  return data.map((c) => ({
    id: c.id,
    pacienteId: c.patient_id as string,
    paciente: c.patients?.full_name ?? "",
    inicio: new Date(c.starts_at),
    fin: new Date(c.ends_at),
    tipo: c.appointment_types?.name ?? null,
    tipoId: c.type_id,
    estado: c.status,
  }));
}

// Cancela una cita: primero en Calendar (la verdad de la ocupación), luego en la base.
export async function cancelarCita(db: Db, cal: CalendarClient | null, citaId: string, motivo: string): Promise<boolean> {
  const { data: cita, error } = await db.from("appointments").select("id, google_event_id").eq("id", citaId).maybeSingle();
  if (error || !cita) return false;
  if (cita.google_event_id) {
    if (!cal) {
      exigirCalendario(cal);
      return false;
    }
    try {
      await cal.cancelarEvento(cita.google_event_id);
    } catch {
      return false;
    }
  }
  const { error: e2 } = await db
    .from("appointments")
    .update({ status: "cancelada", cancelled_at: new Date().toISOString(), cancel_reason: motivo })
    .eq("id", citaId);
  return !e2;
}

// El paciente confirmó que asistirá. Confirmar dos veces no cambia nada.
export async function confirmarCita(db: Db, citaId: string, ahora: Date = new Date()): Promise<boolean> {
  const { error } = await db
    .from("appointments")
    .update({ status: "confirmada", confirmed_at: ahora.toISOString() })
    .eq("id", citaId)
    .eq("status", "programada");
  if (error) return false;
  const { data } = await db.from("appointments").select("status").eq("id", citaId).maybeSingle();
  return data?.status === "confirmada";
}

// Lo que `reminders` necesita de una cita vinculada a un paciente.
export type CitaParaAviso = {
  id: string;
  estado: Enums["appointment_status"];
  activa: boolean;
  inicio: Date;
  creada: Date;
  pacienteId: string;
  nombre: string;
  telefono: string;
  correo: string | null;
};

const COLUMNAS_AVISO = "id, status, starts_at, created_at, patients!inner(id, full_name, phone_e164, email)";

function aCitaParaAviso(c: {
  id: string;
  status: Enums["appointment_status"];
  starts_at: string;
  created_at: string;
  patients: { id: string; full_name: string; phone_e164: string; email: string | null };
}): CitaParaAviso {
  return {
    id: c.id,
    estado: c.status,
    activa: c.status === "programada" || c.status === "confirmada",
    inicio: new Date(c.starts_at),
    creada: new Date(c.created_at),
    pacienteId: c.patients.id,
    nombre: c.patients.full_name,
    telefono: c.patients.phone_e164,
    correo: c.patients.email,
  };
}

export async function citasParaRecordar(db: Db, desde: Date, hasta: Date): Promise<CitaParaAviso[]> {
  const { data, error } = await db
    .from("appointments")
    .select(COLUMNAS_AVISO)
    .in("status", ["programada", "confirmada"])
    .gt("starts_at", desde.toISOString())
    .lt("starts_at", hasta.toISOString())
    .order("starts_at");
  if (error) throw new Error("No se pudieron leer las citas por recordar");
  return data.map(aCitaParaAviso);
}

export async function citaParaAviso(db: Db, citaId: string): Promise<CitaParaAviso | null> {
  const { data, error } = await db.from("appointments").select(COLUMNAS_AVISO).eq("id", citaId).maybeSingle();
  if (error) throw new Error("No se pudo leer la cita");
  return data ? aCitaParaAviso(data) : null;
}

// --- Cambios que llegan de Google Calendar (google-calendar-sync § Flujos) ---

export type ResumenSync = { creadas: number; actualizadas: number; canceladas: number; sinVincular: number };

type CitaExistente = { id: string; patient_id: string | null; type_id: number | null; status: Enums["appointment_status"]; starts_at: string; ends_at: string; google_etag: string | null };

async function buscarCita(db: Db, eventId: string, appointmentId: string | null): Promise<CitaExistente | null> {
  const columnas = "id, patient_id, type_id, status, starts_at, ends_at, google_etag";
  if (appointmentId && /^[0-9a-f-]{36}$/i.test(appointmentId)) {
    const { data } = await db.from("appointments").select(columnas).eq("id", appointmentId).maybeSingle();
    if (data) return data;
  }
  const { data } = await db.from("appointments").select(columnas).eq("google_event_id", eventId).maybeSingle();
  return data ?? null;
}

// Paciente de un evento hecho a mano: solo si el teléfono del título corresponde a uno solo.
async function pacienteDelTitulo(db: Db, telefono: string | null): Promise<string | null> {
  if (!telefono) return null;
  const candidatos = await pacientesPorTelefono(db, telefono);
  return candidatos.length === 1 ? candidatos[0].id : null;
}

export async function aplicarCambiosDeCalendario(db: Db, cambios: CambioDeCalendario[]): Promise<ResumenSync> {
  const resumen: ResumenSync = { creadas: 0, actualizadas: 0, canceladas: 0, sinVincular: 0 };
  const tipos = await tiposDeCita(db);

  for (const cambio of cambios) {
    if (cambio.tipo === "ignorado") continue;
    const existente = await buscarCita(db, cambio.eventId, cambio.appointmentId);

    if (cambio.tipo === "cancelado") {
      if (existente && existente.status !== "cancelada") {
        await db
          .from("appointments")
          .update({ status: "cancelada", cancelled_at: new Date().toISOString(), cancel_reason: "Cancelada en Calendar" })
          .eq("id", existente.id);
        resumen.canceladas++;
      }
      continue;
    }

    const tipo = tipos.find((t) => t.codigo === cambio.interpretado.tipo) ?? null;
    if (existente) {
      const cambioDeHora = new Date(existente.starts_at).getTime() !== cambio.inicio.getTime();
      const movida =
        new Date(existente.starts_at).getTime() !== cambio.inicio.getTime() ||
        new Date(existente.ends_at).getTime() !== cambio.fin.getTime();
      if (movida || existente.google_etag !== cambio.etag) {
        await db
          .from("appointments")
          .update({
            starts_at: cambio.inicio.toISOString(),
            ends_at: cambio.fin.toISOString(),
            google_event_id: cambio.eventId,
            google_etag: cambio.etag,
            calendar_title: cambio.titulo,
            // La secretaria corrigió el título de una cita sin vincular.
            ...(existente.patient_id
              ? {}
              : {
                  patient_id: await pacienteDelTitulo(db, cambio.interpretado.telefono),
                  type_id: existente.type_id ?? tipo?.id ?? null,
                }),
            // El paciente confirmó otra hora: se le vuelve a preguntar.
            ...(cambioDeHora && existente.status === "confirmada" ? { status: "programada" as const, confirmed_at: null } : {}),
          })
          .eq("id", existente.id);
        resumen.actualizadas++;
      }
      continue;
    }

    // Evento nuevo hecho a mano: se vincula si el teléfono corresponde a un solo paciente.
    const pacienteId = await pacienteDelTitulo(db, cambio.interpretado.telefono);
    const { error } = await db.from("appointments").insert({
      patient_id: pacienteId,
      type_id: tipo?.id ?? null,
      starts_at: cambio.inicio.toISOString(),
      ends_at: cambio.fin.toISOString(),
      status: "programada",
      source: "calendario_manual",
      google_event_id: cambio.eventId,
      google_etag: cambio.etag,
      calendar_title: cambio.titulo,
    });
    if (!error) {
      resumen.creadas++;
      if (!pacienteId) resumen.sinVincular++;
    }
  }
  return resumen;
}

// Sincronización incremental completa: lee el token, aplica los cambios y guarda el nuevo token.
export async function sincronizarCalendario(db: Db, cal: CalendarClient, ahora: Date = new Date()): Promise<ResumenSync> {
  const estado = await leerEstadoSync(db, cal.calendarId);
  const lectura = await leerCambios(cal, estado.syncToken, instanteLocal(ahora, "00:00"));
  const resumen = await aplicarCambiosDeCalendario(db, lectura.cambios);
  await guardarSyncToken(db, cal.calendarId, lectura.syncToken ?? estado.syncToken);
  return resumen;
}
