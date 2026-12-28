// Recordatorios contra Supabase local, con WhatsApp, correo y reloj simulados. Datos ficticios.
// Usa fechas de 2031: los recordatorios de la semilla de demostración quedan vencidos y se omiten.

import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Correo } from "@/lib/email";
import { getWhatsAppConfig, type Salida } from "@/lib/whatsapp";
import { aplicarCambiosDeCalendario } from "@/modules/agenda";
import { procesarMensaje } from "@/modules/conversation";
import { ejecutarRecordatorios } from "@/modules/reminders";
import type { Database } from "@/types/database";

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const TEL = `5037${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const config = getWhatsAppConfig({
  WHATSAPP_ACCESS_TOKEN: "x",
  WHATSAPP_PHONE_NUMBER_ID: "1",
  WHATSAPP_APP_SECRET: "x",
  WHATSAPP_VERIFY_TOKEN: "x",
  BOT_ENABLED: "1",
  WHATSAPP_TEST_NUMBERS: TEL,
})!;

const CITA = "2031-01-06T19:00:00.000Z"; // lunes 1:00 p. m.
const DOS_DIAS = new Date("2031-01-04T16:01:00Z"); // sábado 10:01 a. m.
let wa: { tel: string; salida: Salida }[] = [];
let correos: Correo[] = [];
let fallaWa = false;

const pasada = (ahora: Date, cfg = config) =>
  ejecutarRecordatorios({
    db,
    config: cfg,
    correo: null,
    ahora: () => ahora,
    enviar: async (tel, salida) => {
      if (fallaWa) throw new Error("Meta respondió 500");
      wa.push({ tel, salida });
      return `wamid.${randomUUID()}`;
    },
    enviarCorreo: async (c) => {
      correos.push(c);
      return randomUUID();
    },
  });

async function limpiar() {
  const { data: conv } = await db.from("conversations").select("id").eq("wa_phone", `+${TEL}`);
  for (const { id } of conv ?? []) {
    await db.from("handoff_requests").delete().eq("conversation_id", id);
    await db.from("messages").delete().eq("conversation_id", id);
    await db.from("conversations").delete().eq("id", id);
  }
  await db.from("appointments").delete().gte("starts_at", "2030-12-01T00:00:00Z");
  await db.from("patients").delete().eq("phone_e164", `+${TEL}`);
}

let citaId = "";
beforeEach(async () => {
  await limpiar();
  wa = [];
  correos = [];
  fallaWa = false;
  const { data: p } = await db
    .from("patients")
    .insert({ full_name: "Paciente de Prueba Recordatorio", phone_e164: `+${TEL}`, email: "paciente@ejemplo.test", source: "semilla" })
    .select("id")
    .single();
  const { data: c } = await db
    .from("appointments")
    .insert({
      patient_id: p!.id,
      type_id: 2,
      starts_at: CITA,
      ends_at: "2031-01-06T19:30:00Z",
      source: "calendario_manual",
      google_event_id: `rec-${randomUUID()}`,
    })
    .select("id")
    .single();
  citaId = c!.id;
});
afterAll(limpiar);

const filas = async () => (await db.from("reminders").select("*").eq("appointment_id", citaId).order("scheduled_for")).data!;
const casos = async () =>
  (await db.from("handoff_requests").select("reason, status, conversations!inner(wa_phone)").eq("conversations.wa_phone", `+${TEL}`)).data!;
const tocar = (accion: string) =>
  procesarMensaje(
    { db, cal: null, config, enlacePrivacidad: "x", ahora: () => DOS_DIAS, enviar: async () => `wamid.${randomUUID()}` },
    {
      waMessageId: `wamid.in.${randomUUID()}`,
      telefono: TEL,
      instante: new Date(),
      entrada: { tipo: "respuesta", id: `rec:${accion}:${citaId}`, titulo: accion, via: "boton" },
    },
  );

describe("recordatorios contra Supabase local", () => {
  it("envía por los dos canales una sola vez, aunque dos cron corran a la vez", async () => {
    await Promise.all([pasada(DOS_DIAS), pasada(DOS_DIAS)]);
    await pasada(DOS_DIAS);
    expect(wa).toHaveLength(1);
    expect(correos).toHaveLength(1);
    expect(wa[0].salida).toMatchObject({ tipo: "plantilla", nombre: "recordatorio_2_dias" });
    await pasada(new Date("2031-01-06T15:01:00Z")); // lunes 9:01 a. m.
    expect(wa.map((m) => (m.salida.tipo === "plantilla" ? m.salida.nombre : ""))).toContain("recordatorio_dia_cita");
    expect(correos).toHaveLength(2);
  });

  it("sin respuesta en 24 horas abre un solo caso; al confirmar tarde se resuelve", async () => {
    await pasada(DOS_DIAS);
    expect((await pasada(new Date(DOS_DIAS.getTime() + 23 * 3_600_000))).casos).toBe(0);
    const despues = new Date(DOS_DIAS.getTime() + 24 * 3_600_000);
    expect((await pasada(despues)).casos).toBe(1);
    expect((await pasada(despues)).casos).toBe(0);
    expect(await casos()).toHaveLength(1);
    expect(await tocar("confirmar")).toBe("respondido");
    expect((await casos())[0].status).toBe("resuelto");
    const { data } = await db.from("appointments").select("status").eq("id", citaId).single();
    expect(data!.status).toBe("confirmada");
  });

  it("si confirma a tiempo no hay caso, y confirma aunque la secretaria tenga la conversación", async () => {
    await pasada(DOS_DIAS);
    await db.from("conversations").update({ needs_human: true }).eq("wa_phone", `+${TEL}`);
    expect(await tocar("confirmar")).toBe("respondido");
    const { data } = await db.from("conversations").select("needs_human").eq("wa_phone", `+${TEL}`).single();
    expect(data!.needs_human).toBe(true);
    expect((await pasada(new Date(DOS_DIAS.getTime() + 25 * 3_600_000))).casos).toBe(0);
  });

  it("si WhatsApp falla, el correo sale igual y la secretaria recibe el caso", async () => {
    fallaWa = true;
    const r = await pasada(DOS_DIAS);
    expect(r).toMatchObject({ enviados: 1, fallidos: 1, casos: 1 });
    expect(correos).toHaveLength(1);
  });

  it("cita cancelada: no se envía; cita movida: vuelve a programarse y a pedir confirmación", async () => {
    await pasada(DOS_DIAS);
    await tocar("confirmar");
    const { data: c } = await db.from("appointments").select("google_event_id").eq("id", citaId).single();
    await aplicarCambiosDeCalendario(db, [
      {
        tipo: "cita",
        eventId: c!.google_event_id!,
        etag: "nuevo",
        appointmentId: null,
        inicio: new Date("2031-01-08T21:00:00Z"),
        fin: new Date("2031-01-08T21:30:00Z"),
        titulo: "Prueba",
        interpretado: { nombre: null, telefono: null, tipo: null },
      },
    ]);
    const { data: movida } = await db.from("appointments").select("status").eq("id", citaId).single();
    expect(movida!.status).toBe("programada");
    await pasada(new Date("2031-01-06T16:01:00Z")); // dos días antes de la hora nueva
    expect(wa).toHaveLength(2);
    await db.from("appointments").update({ status: "cancelada" }).eq("id", citaId);
    await pasada(new Date("2031-01-08T15:01:00Z"));
    expect(wa).toHaveLength(2);
    expect((await filas()).filter((f) => f.kind === "mismo_dia").every((f) => f.status === "omitido")).toBe(true);
  });

  it("antes del piloto no escribe a nadie fuera de la lista de prueba, tampoco por correo", async () => {
    await pasada(DOS_DIAS, { ...config, numerosDePrueba: ["50300000000"] });
    expect(wa).toHaveLength(0);
    expect(correos).toHaveLength(0);
  });

  it("un envío interrumpido no se repite", async () => {
    await pasada(new Date("2031-01-04T15:00:00Z")); // solo programa
    await db.from("reminders").update({ claimed_at: "2031-01-04T16:00:00Z" }).eq("appointment_id", citaId).eq("kind", "dos_dias");
    await pasada(new Date("2031-01-04T16:30:00Z"));
    expect(wa).toHaveLength(0);
    expect((await filas()).filter((f) => f.kind === "dos_dias").every((f) => f.status === "fallido")).toBe(true);
  });
});

describe("atraso", () => {
  it("muchos recordatorios vencidos no frenan a los vigentes", async () => {
    const { data: p } = await db.from("patients").select("id").eq("phone_e164", `+${TEL}`).single();
    const viejas = Array.from({ length: 30 }, (_, i) => ({
      patient_id: p!.id,
      starts_at: `2030-12-${String(i + 1).padStart(2, "0")}T19:00:00Z`,
      ends_at: `2030-12-${String(i + 1).padStart(2, "0")}T19:30:00Z`,
      source: "calendario_manual" as const,
    }));
    const { data: citas } = await db.from("appointments").insert(viejas).select("id, starts_at");
    await db
      .from("reminders")
      .insert(citas!.map((c) => ({ appointment_id: c.id, channel: "whatsapp" as const, kind: "mismo_dia" as const, scheduled_for: c.starts_at, cita_at: c.starts_at })));
    await pasada(DOS_DIAS);
    expect(wa).toHaveLength(1);
  });
});

describe("título corregido en Calendar", () => {
  it("vincula la cita que estaba sin paciente", async () => {
    const { data: c } = await db
      .from("appointments")
      .insert({ starts_at: "2031-02-03T19:00:00Z", ends_at: "2031-02-03T19:30:00Z", source: "calendario_manual", google_event_id: `rec-${randomUUID()}` })
      .select("id, google_event_id")
      .single();
    await aplicarCambiosDeCalendario(db, [
      {
        tipo: "cita",
        eventId: c!.google_event_id!,
        etag: "corregido",
        appointmentId: null,
        inicio: new Date("2031-02-03T19:00:00Z"),
        fin: new Date("2031-02-03T19:30:00Z"),
        titulo: "Prueba",
        interpretado: { nombre: "Prueba", telefono: `+${TEL}`, tipo: "control" },
      },
    ]);
    const { data } = await db.from("appointments").select("patient_id, type_id").eq("id", c!.id).single();
    expect(data!.patient_id).not.toBeNull();
    expect(data!.type_id).toBe(2);
  });
});
