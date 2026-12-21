import { describe, expect, it, vi } from "vitest";
import { CalendarClient, SyncTokenVencido, deEventoApi } from "@/lib/google";
import { armarTitulo, avisoValido, interpretarTitulo, normalizarEvento, telefonoE164, tokenDeCanal } from "@/modules/sync";

describe("título de la secretaria", () => {
  it("lee el formato Nombre · Teléfono · Tipo", () => {
    expect(interpretarTitulo("Paciente de Prueba · 7000-0000 · Control")).toEqual({
      nombre: "Paciente de Prueba",
      telefono: "+50370000000",
      tipo: "control",
    });
  });

  it("acepta otros separadores, orden y variantes del tipo", () => {
    expect(interpretarTitulo("Primera vez | +503 7000 0001 | Paciente de Prueba Dos")).toEqual({
      nombre: "Paciente de Prueba Dos",
      telefono: "+50370000001",
      tipo: "primera_vez",
    });
    expect(interpretarTitulo("Paciente de Prueba - 2200-0000").tipo).toBeNull();
  });

  it("un título libre queda sin teléfono (cita sin vincular)", () => {
    expect(interpretarTitulo("Paciente de Prueba")).toEqual({ nombre: "Paciente de Prueba", telefono: null, tipo: null });
    expect(interpretarTitulo(null)).toEqual({ nombre: null, telefono: null, tipo: null });
  });

  it("normaliza teléfonos de El Salvador", () => {
    expect(telefonoE164("7000-0000")).toBe("+50370000000");
    expect(telefonoE164("50370000000")).toBe("+50370000000");
    expect(telefonoE164("1234")).toBeNull();
  });

  it("el bot escribe el título en el mismo formato que lee", () => {
    const titulo = armarTitulo("Paciente de Prueba", "+50370000000", "primera_vez");
    expect(titulo).toBe("Paciente de Prueba · 7000-0000 · Primera vez");
    expect(interpretarTitulo(titulo)).toEqual({ nombre: "Paciente de Prueba", telefono: "+50370000000", tipo: "primera_vez" });
  });
});

describe("eventos de Calendar", () => {
  it("normaliza cancelados, de día completo y con hora", () => {
    expect(normalizarEvento(deEventoApi({ id: "e1", status: "cancelled" })!)).toEqual({ tipo: "cancelado", eventId: "e1", appointmentId: null });
    expect(normalizarEvento(deEventoApi({ id: "e2", start: { date: "2026-12-24" }, end: { date: "2026-12-25" } })!).tipo).toBe("ignorado");
    const cita = normalizarEvento(
      deEventoApi({
        id: "e3",
        etag: '"1"',
        summary: "Paciente de Prueba · 7000-0000 · Control",
        start: { dateTime: "2026-12-21T13:00:00-06:00" },
        end: { dateTime: "2026-12-21T13:30:00-06:00" },
        extendedProperties: { private: { appointmentId: "abc" } },
      })!,
    );
    expect(cita).toMatchObject({ tipo: "cita", eventId: "e3", appointmentId: "abc", interpretado: { tipo: "control" } });
  });
});

describe("cliente de Calendar (sin red)", () => {
  const config = { clientId: "id", clientSecret: "secreto", refreshToken: "refresh", calendarId: "citas@group.calendar.google.com" };

  function falsoFetch(respuestas: ((url: string, init?: RequestInit) => Response)[]) {
    let i = 0;
    return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("oauth2.googleapis.com")) return Response.json({ access_token: "acceso", expires_in: 3600 });
      return respuestas[i++](u, init);
    });
  }

  it("renueva el token una vez y lo reutiliza", async () => {
    const fetcher = falsoFetch([
      () => Response.json({ calendars: { [config.calendarId]: { busy: [] } } }),
      () => Response.json({ calendars: { [config.calendarId]: { busy: [{ start: "2026-12-21T19:00:00Z", end: "2026-12-21T19:30:00Z" }] } } }),
    ]);
    const cal = new CalendarClient(config, fetcher as unknown as typeof fetch);
    await cal.ocupado(new Date(), new Date());
    const ocupado = await cal.ocupado(new Date(), new Date());
    expect(ocupado).toEqual([{ inicio: new Date("2026-12-21T19:00:00Z"), fin: new Date("2026-12-21T19:30:00Z") }]);
    expect(fetcher.mock.calls.filter(([u]) => String(u).includes("oauth2")).length).toBe(1);
  });

  it("crea el evento con el id de la cita en propiedades privadas", async () => {
    const fetcher = falsoFetch([
      (_u, init) => {
        const cuerpo = JSON.parse(String(init?.body));
        expect(cuerpo.extendedProperties.private.appointmentId).toBe("cita-1");
        return Response.json({ id: "ev1", etag: '"e"', status: "confirmed", start: cuerpo.start, end: cuerpo.end, extendedProperties: cuerpo.extendedProperties });
      },
    ]);
    const cal = new CalendarClient(config, fetcher as unknown as typeof fetch);
    const e = await cal.crearEvento({ titulo: "Paciente de Prueba · 7000-0000 · Control", inicio: new Date(), fin: new Date(), appointmentId: "cita-1" });
    expect(e).toMatchObject({ id: "ev1", appointmentId: "cita-1" });
  });

  it("un syncToken vencido (410) avisa con SyncTokenVencido", async () => {
    const fetcher = falsoFetch([() => new Response("gone", { status: 410 })]);
    const cal = new CalendarClient(config, fetcher as unknown as typeof fetch);
    await expect(cal.cambios("viejo", new Date())).rejects.toBeInstanceOf(SyncTokenVencido);
  });

  it("recorre todas las páginas de cambios", async () => {
    const fetcher = falsoFetch([
      () => Response.json({ items: [{ id: "a", status: "cancelled" }], nextPageToken: "p2" }),
      (u) => {
        expect(u).toContain("pageToken=p2");
        return Response.json({ items: [{ id: "b", status: "cancelled" }], nextSyncToken: "nuevo" });
      },
    ]);
    const cal = new CalendarClient(config, fetcher as unknown as typeof fetch);
    const pagina = await cal.cambios("t", new Date());
    expect(pagina.eventos.map((e) => e.id)).toEqual(["a", "b"]);
    expect(pagina.syncToken).toBe("nuevo");
  });

  it("cancelar un evento que ya no existe no es error", async () => {
    const fetcher = falsoFetch([() => new Response(null, { status: 410 })]);
    await expect(new CalendarClient(config, fetcher as unknown as typeof fetch).cancelarEvento("x")).resolves.toBeUndefined();
  });
});

describe("avisos push", () => {
  it("el token del canal se valida contra el secreto", () => {
    expect(avisoValido(tokenDeCanal("s"), "s")).toBe(true);
    expect(avisoValido(tokenDeCanal("otro"), "s")).toBe(false);
    expect(avisoValido(null, "s")).toBe(false);
  });
});
