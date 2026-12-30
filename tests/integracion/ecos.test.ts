// Coexistencia contra Supabase local: la secretaria contesta desde el celular (ADR-0018).
// Teléfonos ficticios; cada prueba borra lo que creó.

import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { getWhatsAppConfig, type Eco, type Salida } from "@/lib/whatsapp";
import { procesarEco, procesarMensaje } from "@/modules/conversation";
import type { Database } from "@/types/database";

const db = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const TELEFONO = `5037${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const HORA = 3_600_000;
const T0 = new Date("2026-12-30T16:00:00Z").getTime();

const enviados: Salida[] = [];
const deps = {
  db,
  cal: null,
  config: getWhatsAppConfig({
    WHATSAPP_ACCESS_TOKEN: "x",
    WHATSAPP_PHONE_NUMBER_ID: "1",
    WHATSAPP_APP_SECRET: "x",
    WHATSAPP_VERIFY_TOKEN: "x",
    BOT_ENABLED: "1",
    WHATSAPP_TEST_NUMBERS: TELEFONO,
  })!,
  enlacePrivacidad: "https://ejemplo.test/privacidad",
  enviar: async (_tel: string, s: Salida) => {
    enviados.push(s);
    return `wamid.${randomUUID()}`;
  },
};

const escribe = (horas: number, t = "Hola") =>
  procesarMensaje(deps, {
    waMessageId: `wamid.in.${randomUUID()}`,
    telefono: TELEFONO,
    instante: new Date(T0 + horas * HORA),
    entrada: { tipo: "texto", texto: t },
  });
const eco = (horas: number, texto: string | null = "Le atiendo por aquí", id = `wamid.eco.${randomUUID()}`): Eco => ({
  tipo: "mensaje",
  waMessageId: id,
  telefono: TELEFONO,
  instante: new Date(T0 + horas * HORA),
  texto,
});
async function conversacion() {
  const { data } = await db.from("conversations").select("*, messages(*)").eq("wa_phone", `+${TELEFONO}`).single();
  return data!;
}
const cuerpoDe = async (id: string) =>
  (await db.from("messages").select("body, from_app, direction, kind").eq("wa_message_id", id).single()).data;

afterEach(async () => {
  enviados.length = 0;
  const { data: conv } = await db.from("conversations").select("id").eq("wa_phone", `+${TELEFONO}`).maybeSingle();
  if (!conv) return;
  await db.from("handoff_requests").delete().eq("conversation_id", conv.id);
  await db.from("messages").delete().eq("conversation_id", conv.id);
  await db.from("conversations").delete().eq("id", conv.id);
});

describe("respuestas desde el celular", () => {
  it("guarda el mensaje, pausa el bot y lo devuelve a las 24 horas", async () => {
    expect(await escribe(0)).toBe("respondido");
    const e = eco(1);
    expect(await procesarEco(db, e)).toBe("registrado");
    expect(await procesarEco(db, e)).toBe("duplicado");
    expect(await cuerpoDe(e.waMessageId)).toEqual({ body: "Le atiendo por aquí", from_app: true, direction: "out", kind: "texto" });

    enviados.length = 0;
    expect(await escribe(2, "Gracias")).toBe("en_pausa");
    // Cada respuesta del consultorio vuelve a contar las 24 horas.
    await procesarEco(db, eco(20));
    expect(await escribe(26)).toBe("en_pausa");
    expect(enviados).toEqual([]);

    expect(await escribe(45)).toBe("respondido");
    expect((await conversacion()).needs_human).toBe(false);
    expect(enviados).toHaveLength(1);
  });

  it("con un caso abierto la pausa no vence", async () => {
    await escribe(0);
    await procesarEco(db, eco(1));
    const { id } = await conversacion();
    await db.from("handoff_requests").insert({ conversation_id: id, reason: "Prueba" });
    expect(await escribe(72)).toBe("en_pausa");
    await db.from("handoff_requests").update({ status: "resuelto", resolved_at: new Date().toISOString() }).eq("conversation_id", id);
    expect(await escribe(73)).toBe("respondido");
  });

  it("un eco atrasado no acorta la pausa", async () => {
    await escribe(0);
    await procesarEco(db, eco(10));
    await procesarEco(db, eco(1));
    expect(new Date((await conversacion()).paused_at!).getTime()).toBe(T0 + 10 * HORA);
  });

  it("edita y borra el texto cuando la secretaria lo hace en el celular", async () => {
    await escribe(0);
    const e = eco(1);
    await procesarEco(db, e);
    await procesarEco(db, { tipo: "edicion", waMessageId: e.waMessageId, texto: "Corregido" });
    expect((await cuerpoDe(e.waMessageId))?.body).toBe("Corregido");
    await procesarEco(db, { tipo: "borrado", waMessageId: e.waMessageId });
    expect((await cuerpoDe(e.waMessageId))?.body).toBeNull();
  });

  it("no copia el texto a quien no es paciente ni ha escrito, pero sí pausa el bot", async () => {
    const e = eco(0, "Mensaje a otra persona");
    await procesarEco(db, e);
    await procesarEco(db, { tipo: "edicion", waMessageId: e.waMessageId, texto: "Otro texto" });
    expect((await cuerpoDe(e.waMessageId))?.body).toBeNull();
    expect(await escribe(1)).toBe("en_pausa");
  });
});
