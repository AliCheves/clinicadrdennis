// Cliente delgado de Google Calendar con fetch, sin el SDK googleapis (fase-1-auditoria §5, D3).
// Solo el módulo `sync` lo usa (google-calendar-sync § Fronteras).
// verify: forma de las respuestas contra la documentación vigente de la API de Calendar v3.

import type { GoogleConfig } from "./config";

type Fetch = typeof fetch;

const API = "https://www.googleapis.com/calendar/v3";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleError";
  }
}

// El syncToken venció (HTTP 410): hay que hacer una sincronización completa.
export class SyncTokenVencido extends Error {
  constructor() {
    super("El syncToken de Calendar venció");
    this.name = "SyncTokenVencido";
  }
}

export type Intervalo = { inicio: Date; fin: Date };

export type EventoCalendar = {
  id: string;
  etag: string | null;
  estado: "confirmed" | "tentative" | "cancelled";
  titulo: string | null;
  inicio: Date | null; // null en eventos de día completo
  fin: Date | null;
  diaCompleto: boolean;
  diaInicio: string | null; // "AAAA-MM-DD" en eventos de día completo
  diaFin: string | null; // exclusivo
  appointmentId: string | null; // extendedProperties.private.appointmentId
};

export type NuevoEvento = {
  titulo: string;
  inicio: Date;
  fin: Date;
  appointmentId: string;
};

export type PaginaDeCambios = { eventos: EventoCalendar[]; syncToken: string | null };

type EventoApi = {
  id?: string;
  etag?: string;
  status?: string;
  summary?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
};

export function deEventoApi(e: EventoApi): EventoCalendar | null {
  if (!e.id) return null;
  const estado = e.status === "cancelled" || e.status === "tentative" ? e.status : "confirmed";
  const diaCompleto = !e.start?.dateTime && !!e.start?.date;
  return {
    id: e.id,
    etag: e.etag ?? null,
    estado,
    titulo: e.summary ?? null,
    inicio: e.start?.dateTime ? new Date(e.start.dateTime) : null,
    fin: e.end?.dateTime ? new Date(e.end.dateTime) : null,
    diaCompleto,
    diaInicio: diaCompleto ? (e.start?.date ?? null) : null,
    diaFin: diaCompleto ? (e.end?.date ?? null) : null,
    appointmentId: e.extendedProperties?.private?.appointmentId ?? null,
  };
}

export class CalendarClient {
  private token: { valor: string; vence: number } | null = null;

  constructor(
    private readonly config: GoogleConfig,
    private readonly fetcher: Fetch = fetch,
    private readonly ahora: () => number = Date.now,
  ) {}

  get calendarId(): string {
    return this.config.calendarId;
  }

  private async tokenDeAcceso(): Promise<string> {
    if (this.token && this.token.vence > this.ahora() + 60_000) return this.token.valor;
    const res = await this.fetcher(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: this.config.refreshToken,
        grant_type: "refresh_token",
      }).toString(),
    });
    if (!res.ok) throw new GoogleError(`Google rechazó la renovación del token (${res.status})`, res.status);
    const datos = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!datos.access_token) throw new GoogleError("Google no devolvió un token de acceso", 500);
    this.token = { valor: datos.access_token, vence: this.ahora() + (datos.expires_in ?? 3600) * 1000 };
    return this.token.valor;
  }

  private async pedir(ruta: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.tokenDeAcceso();
    const res = await this.fetcher(`${API}${ruta}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    return res;
  }

  private cal(): string {
    return encodeURIComponent(this.config.calendarId);
  }

  // Intervalos ocupados del calendario entre dos instantes.
  async ocupado(desde: Date, hasta: Date): Promise<Intervalo[]> {
    const res = await this.pedir("/freeBusy", {
      method: "POST",
      body: JSON.stringify({
        timeMin: desde.toISOString(),
        timeMax: hasta.toISOString(),
        items: [{ id: this.config.calendarId }],
      }),
    });
    if (!res.ok) throw new GoogleError(`Calendar freeBusy respondió ${res.status}`, res.status);
    const datos = (await res.json()) as {
      calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }>;
    };
    const cal = datos.calendars?.[this.config.calendarId];
    if (!cal || (cal.errors && cal.errors.length > 0)) throw new GoogleError("Calendar no devolvió la ocupación", 502);
    return (cal.busy ?? []).map((b) => ({ inicio: new Date(b.start), fin: new Date(b.end) }));
  }

  async crearEvento(evento: NuevoEvento): Promise<EventoCalendar> {
    const res = await this.pedir(`/calendars/${this.cal()}/events`, {
      method: "POST",
      body: JSON.stringify({
        summary: evento.titulo,
        start: { dateTime: evento.inicio.toISOString() },
        end: { dateTime: evento.fin.toISOString() },
        extendedProperties: { private: { appointmentId: evento.appointmentId } },
      }),
    });
    if (!res.ok) throw new GoogleError(`Calendar respondió ${res.status} al crear el evento`, res.status);
    const e = deEventoApi((await res.json()) as EventoApi);
    if (!e) throw new GoogleError("Calendar no devolvió el evento creado", 502);
    return e;
  }

  async moverEvento(eventId: string, inicio: Date, fin: Date): Promise<EventoCalendar> {
    const res = await this.pedir(`/calendars/${this.cal()}/events/${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      body: JSON.stringify({ start: { dateTime: inicio.toISOString() }, end: { dateTime: fin.toISOString() } }),
    });
    if (!res.ok) throw new GoogleError(`Calendar respondió ${res.status} al mover el evento`, res.status);
    const e = deEventoApi((await res.json()) as EventoApi);
    if (!e) throw new GoogleError("Calendar no devolvió el evento movido", 502);
    return e;
  }

  // Cancela (borra) el evento. Un evento que ya no existe se da por cancelado.
  async cancelarEvento(eventId: string): Promise<void> {
    const res = await this.pedir(`/calendars/${this.cal()}/events/${encodeURIComponent(eventId)}`, {
      method: "DELETE",
    });
    if (!res.ok && res.status !== 404 && res.status !== 410) {
      throw new GoogleError(`Calendar respondió ${res.status} al cancelar el evento`, res.status);
    }
  }

  // Cambios desde el último syncToken, o todos los eventos desde `desde` si no hay token.
  async cambios(syncToken: string | null, desde: Date): Promise<PaginaDeCambios> {
    const eventos: EventoCalendar[] = [];
    let pageToken: string | undefined;
    let nuevoToken: string | null = null;
    do {
      const q = new URLSearchParams({ singleEvents: "true", maxResults: "250", showDeleted: "true" });
      if (syncToken) q.set("syncToken", syncToken);
      else q.set("timeMin", desde.toISOString());
      if (pageToken) q.set("pageToken", pageToken);
      const res = await this.pedir(`/calendars/${this.cal()}/events?${q.toString()}`);
      if (res.status === 410) throw new SyncTokenVencido();
      if (!res.ok) throw new GoogleError(`Calendar respondió ${res.status} al listar eventos`, res.status);
      const datos = (await res.json()) as { items?: EventoApi[]; nextPageToken?: string; nextSyncToken?: string };
      for (const item of datos.items ?? []) {
        const e = deEventoApi(item);
        if (e) eventos.push(e);
      }
      pageToken = datos.nextPageToken;
      nuevoToken = datos.nextSyncToken ?? nuevoToken;
    } while (pageToken);
    return { eventos, syncToken: nuevoToken };
  }

  // Abre un canal de avisos push. Google llama a `direccion` con X-Goog-Channel-Token = `token`.
  async vigilar(canalId: string, direccion: string, token: string): Promise<{ vence: Date | null; recursoId: string | null }> {
    const res = await this.pedir(`/calendars/${this.cal()}/events/watch`, {
      method: "POST",
      body: JSON.stringify({ id: canalId, type: "web_hook", address: direccion, token }),
    });
    if (!res.ok) throw new GoogleError(`Calendar respondió ${res.status} al abrir el canal`, res.status);
    const datos = (await res.json()) as { expiration?: string; resourceId?: string };
    return {
      vence: datos.expiration ? new Date(Number(datos.expiration)) : null,
      recursoId: datos.resourceId ?? null,
    };
  }
}
