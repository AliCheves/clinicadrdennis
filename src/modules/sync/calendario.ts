// Puente con Google Calendar para el resto del sistema (solo `sync` habla con Calendar).
// No escribe en `appointments`: entrega cambios normalizados a `agenda` (modules-overview).

import { CalendarClient, SyncTokenVencido, getGoogleConfig, type EventoCalendar, type Intervalo } from "@/lib/google";
import { interpretarTitulo, type TituloInterpretado } from "./titulo";

export type CambioDeCalendario =
  | { tipo: "cancelado"; eventId: string; appointmentId: string | null }
  | {
      tipo: "cita";
      eventId: string;
      etag: string | null;
      appointmentId: string | null;
      inicio: Date;
      fin: Date;
      titulo: string | null;
      interpretado: TituloInterpretado;
    }
  | { tipo: "ignorado"; eventId: string };

export function normalizarEvento(e: EventoCalendar): CambioDeCalendario {
  if (e.estado === "cancelled") return { tipo: "cancelado", eventId: e.id, appointmentId: e.appointmentId };
  // Día completo: ocupa (bloqueo), pero no es una cita (fase-1-auditoria, D6).
  if (e.diaCompleto || !e.inicio || !e.fin) return { tipo: "ignorado", eventId: e.id };
  return {
    tipo: "cita",
    eventId: e.id,
    etag: e.etag,
    appointmentId: e.appointmentId,
    inicio: e.inicio,
    fin: e.fin,
    titulo: e.titulo,
    interpretado: interpretarTitulo(e.titulo),
  };
}

export function calendarioDisponible(): CalendarClient | null {
  const config = getGoogleConfig();
  return config ? new CalendarClient(config) : null;
}

// Ocupación real del calendario. Los eventos de día completo vienen en freeBusy como ocupados.
export async function ocupacionDeCalendario(cal: CalendarClient, desde: Date, hasta: Date): Promise<Intervalo[]> {
  return cal.ocupado(desde, hasta);
}

export type LecturaDeCambios = { cambios: CambioDeCalendario[]; syncToken: string | null; completa: boolean };

// Lee los cambios desde el último token. Si venció, hace una lectura completa desde `desde`.
export async function leerCambios(cal: CalendarClient, syncToken: string | null, desde: Date): Promise<LecturaDeCambios> {
  try {
    const pagina = await cal.cambios(syncToken, desde);
    return { cambios: pagina.eventos.map(normalizarEvento), syncToken: pagina.syncToken, completa: !syncToken };
  } catch (e) {
    if (!(e instanceof SyncTokenVencido)) throw e;
    const pagina = await cal.cambios(null, desde);
    return { cambios: pagina.eventos.map(normalizarEvento), syncToken: pagina.syncToken, completa: true };
  }
}
