// Flujo completo del bot contra Supabase local, con WhatsApp simulado y sin Google Calendar.
// Datos ficticios ("Paciente de Prueba", teléfonos 7000-xxxx); cada prueba borra lo que creó.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { getWhatsAppConfig, type MensajeEntrante, type Salida } from "@/lib/whatsapp";
import { aplicarCambiosDeCalendario } from "@/modules/agenda";
import { procesarMensaje } from "@/modules/conversation";
import { normalizarEvento } from "@/modules/sync";
import { deEventoApi } from "@/lib/google";
import type { Database } from "@/types/database";

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

// Semana futura fija y lejana: la semilla de demostración usa fechas relativas a hoy y no debe ocuparla.
const AHORA = new Date("2032-01-04T15:00:00Z"); // domingo 4 de enero de 2032, 9:00 a. m.
const TELEFONO = `5037${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const config = getWhatsAppConfig({
  WHATSAPP_ACCESS_TOKEN: "x",
  WHATSAPP_PHONE_NUMBER_ID: "1",
  WHATSAPP_APP_SECRET: "x",
  WHATSAPP_VERIFY_TOKEN: "x",
  BOT_ENABLED: "1",
  WHATSAPP_TEST_NUMBERS: TELEFONO,
})!;

const enviados: Salida[] = [];
const deps = {
  db,
  cal: null,
  config,
  enlacePrivacidad: "https://ejemplo.test/privacidad",
  enviar: async (_tel: string, s: Salida) => {
    enviados.push(s);
    return `wamid.${randomUUID()}`;
  },
  ahora: () => AHORA,
};

let n = 0;
function mensaje(entrada: MensajeEntrante["entrada"], id: string = `wamid.in.${randomUUID()}`): MensajeEntrante {
  n++;
  return { waMessageId: id, telefono: TELEFONO, instante: new Date(Date.now() + n), entrada };
}
const boton = (id: string) => mensaje({ tipo: "respuesta", id, titulo: id, via: "boton" });
const texto = (t: string) => mensaje({ tipo: "texto", texto: t });
const ultimosIds = () => {
  const s = enviados.at(-1)!;
  return s.tipo === "lista" ? s.filas.map((f) => f.id) : s.tipo === "botones" ? s.botones.map((b) => b.id) : [];
};

async function limpiar() {
  const { data: conv } = await db.from("conversations").select("id").eq("wa_phone", `+${TELEFONO}`).maybeSingle();
  if (conv) {
    await db.from("handoff_requests").delete().eq("conversation_id", conv.id);
    await db.from("messages").delete().eq("conversation_id", conv.id);
    await db.from("conversations").delete().eq("id", conv.id);
  }
  const { data: pacientes } = await db.from("patients").select("id").eq("phone_e164", `+${TELEFONO}`);
  const ids = (pacientes ?? []).map((p) => p.id);
  if (ids.length) {
    await db.from("appointments").delete().in("patient_id", ids);
    await db.from("patients").delete().in("id", ids);
  }
  await db.from("appointments").delete().like("calendar_title", "%Integración%");
}

beforeAll(limpiar);
afterAll(limpiar);

describe("bot contra Supabase local", () => {
  it("registra un paciente nuevo y agenda sin guardar datos sensibles en el historial", async () => {
    expect(await procesarMensaje(deps, texto("Hola"))).toBe("respondido");
    await procesarMensaje(deps, boton("menu:agendar"));
    await procesarMensaje(deps, boton("consent:si"));
    await procesarMensaje(deps, texto("Paciente de Prueba Integración"));
    await procesarMensaje(deps, texto("15/03/1980"));
    await procesarMensaje(deps, boton("correo:no"));
    await procesarMensaje(deps, texto("00000009-9"));
    await procesarMensaje(deps, boton("tipo:2"));
    const dia = ultimosIds()[0];
    expect(dia).toBe("dia:2032-01-05");
    await procesarMensaje(deps, mensaje({ tipo: "respuesta", id: dia, titulo: "", via: "lista" }));
    const hora = ultimosIds()[0];
    await procesarMensaje(deps, mensaje({ tipo: "respuesta", id: hora, titulo: "", via: "lista" }));
    expect(await procesarMensaje(deps, boton("conf:si"))).toBe("respondido");

    const { data: paciente } = await db
      .from("patients")
      .select("id, full_name, birth_date, dui_encrypted, dui_hash, consent_at")
      .eq("phone_e164", `+${TELEFONO}`)
      .single();
    expect(paciente).toMatchObject({ full_name: "Paciente de Prueba Integración", birth_date: "1980-03-15" });
    expect(paciente!.dui_encrypted).not.toBeNull();
    expect(String(paciente!.dui_encrypted)).not.toContain("000000099");
    expect(paciente!.consent_at).not.toBeNull();

    const { data: citas } = await db.from("appointments").select("starts_at, source, status, type_id").eq("patient_id", paciente!.id);
    expect(citas).toEqual([{ starts_at: "2032-01-05T19:00:00+00:00", source: "bot", status: "programada", type_id: 2 }]);

    const { data: conv } = await db.from("conversations").select("id, state, context").eq("wa_phone", `+${TELEFONO}`).single();
    expect(conv!.state).toBe("menu");
    const { data: mensajes } = await db.from("messages").select("body").eq("conversation_id", conv!.id);
    const historial = JSON.stringify(mensajes) + JSON.stringify(conv!.context);
    expect(historial).not.toContain("00000009");
    expect(historial).not.toContain("15/03/1980");
  });

  it("descarta los reintentos de Meta por wa_message_id", async () => {
    const m = texto("menú");
    expect(await procesarMensaje(deps, m)).toBe("respondido");
    expect(await procesarMensaje(deps, { ...m })).toBe("duplicado");
  });

  it("no responde mientras la secretaria tiene la conversación", async () => {
    await procesarMensaje(deps, boton("menu:clinica"));
    const { data: casos } = await db
      .from("handoff_requests")
      .select("status, conversations!inner(wa_phone)")
      .eq("conversations.wa_phone", `+${TELEFONO}`);
    expect(casos).toHaveLength(1);
    expect(await procesarMensaje(deps, texto("¿hola?"))).toBe("en_pausa");
  });

  it("un teléfono fuera de la lista de prueba solo se registra", async () => {
    const otro = { ...deps, config: { ...config, numerosDePrueba: ["50300000000"] } };
    expect(await procesarMensaje(otro, texto("Hola"))).toBe("registrado");
  });
});

describe("reserva sin doble cita", () => {
  it("dos reservas simultáneas de la misma hora: solo una gana", async () => {
    const { data: p } = await db
      .from("patients")
      .insert({ full_name: "Paciente de Prueba Integración Dos", phone_e164: `+${TELEFONO}`, source: "semilla" })
      .select("id")
      .single();
    const args = { p_patient_id: p!.id, p_type_id: 2, p_starts_at: "2032-01-07T21:00:00Z", p_ends_at: "2032-01-07T21:30:00Z" };
    const [a, b] = await Promise.all([db.rpc("reservar_cita_bot", args), db.rpc("reservar_cita_bot", args)]);
    expect([a.data, b.data].filter(Boolean)).toHaveLength(1);
  });
});

describe("cambios que llegan de Calendar", () => {
  it("vincula por teléfono, deja sin vincular lo que no reconoce y refleja cancelaciones", async () => {
    const { data: p } = await db
      .from("patients")
      .insert({ full_name: "Paciente de Prueba Integración Tres", phone_e164: "+50370009988", source: "semilla" })
      .select("id")
      .single();
    const evento = (id: string, summary: string, inicio: string, status = "confirmed") =>
      normalizarEvento(
        deEventoApi({ id, status, summary, start: { dateTime: inicio }, end: { dateTime: new Date(new Date(inicio).getTime() + 30 * 60_000).toISOString() } })!,
      );
    const idA = `int-${randomUUID()}`;
    const idB = `int-${randomUUID()}`;
    const r = await aplicarCambiosDeCalendario(db, [
      evento(idA, "Integración · 7000-9988 · Control", "2032-01-08T21:00:00Z"),
      evento(idB, "Integración sin teléfono", "2032-01-08T21:00:00Z"), // sobreagenda válida (ADR-0016)
    ]);
    expect(r).toMatchObject({ creadas: 2, sinVincular: 1 });
    const { data: vinculada } = await db.from("appointments").select("patient_id, type_id, source").eq("google_event_id", idA).single();
    expect(vinculada).toEqual({ patient_id: p!.id, type_id: 2, source: "calendario_manual" });

    const r2 = await aplicarCambiosDeCalendario(db, [{ tipo: "cancelado", eventId: idB, appointmentId: null }]);
    expect(r2.canceladas).toBe(1);
    await db.from("appointments").delete().eq("patient_id", p!.id);
    await db.from("patients").delete().eq("id", p!.id);
  });
});
