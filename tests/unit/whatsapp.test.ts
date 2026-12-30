import { describe, expect, it, vi } from "vitest";
import {
  aCuerpoMeta,
  enviarMensaje,
  firmaValida,
  firmar,
  getWhatsAppConfig,
  leerWebhook,
  puedeResponder,
  WhatsAppError,
} from "@/lib/whatsapp";

// Teléfonos ficticios del rango de pruebas: nunca números reales.
const SECRETO = "secreto-de-prueba";
const env = {
  WHATSAPP_ACCESS_TOKEN: "token-prueba",
  WHATSAPP_PHONE_NUMBER_ID: "123",
  WHATSAPP_APP_SECRET: SECRETO,
  WHATSAPP_VERIFY_TOKEN: "verificar",
};

describe("firma del webhook", () => {
  const cuerpo = JSON.stringify({ hola: "mundo" });

  it("acepta la firma correcta", () => {
    expect(firmaValida(cuerpo, firmar(cuerpo, SECRETO), SECRETO)).toBe(true);
  });

  it("rechaza firma ausente, mal formada, de otro secreto o de otro cuerpo", () => {
    expect(firmaValida(cuerpo, null, SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, "sha1=abc", SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, "sha256=zz", SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, firmar(cuerpo, "otro"), SECRETO)).toBe(false);
    expect(firmaValida(`${cuerpo} `, firmar(cuerpo, SECRETO), SECRETO)).toBe(false);
    expect(firmaValida(cuerpo, firmar(cuerpo, SECRETO), "")).toBe(false);
  });
});

describe("configuración y barreras", () => {
  it("sin variables no hay configuración", () => {
    expect(getWhatsAppConfig({})).toBeNull();
  });

  it("el bot está apagado salvo BOT_ENABLED=1", () => {
    const config = getWhatsAppConfig(env)!;
    expect(puedeResponder(config, "50370000001")).toBe(false);
    const activo = getWhatsAppConfig({ ...env, BOT_ENABLED: "1" })!;
    expect(puedeResponder(activo, "50370000001")).toBe(true);
  });

  it("con lista de prueba solo responde a esos teléfonos", () => {
    const config = getWhatsAppConfig({ ...env, BOT_ENABLED: "1", WHATSAPP_TEST_NUMBERS: "+503 7000-0001, 50370000002" })!;
    expect(puedeResponder(config, "+50370000001")).toBe(true);
    expect(puedeResponder(config, "50370000002")).toBe(true);
    expect(puedeResponder(config, "50370000003")).toBe(false);
  });
});

describe("lectura del webhook", () => {
  const envolver = (value: unknown) => ({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value }] }],
  });

  it("lee texto, botones, listas y otros tipos", () => {
    const { mensajes } = leerWebhook(
      envolver({
        messages: [
          { id: "w1", from: "50370000001", timestamp: "1766300000", type: "text", text: { body: "Hola" } },
          { id: "w2", from: "50370000001", timestamp: "1766300001", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "menu:agendar", title: "Agendar cita" } } },
          { id: "w3", from: "50370000001", timestamp: "1766300002", type: "interactive", interactive: { type: "list_reply", list_reply: { id: "dia:2026-12-22", title: "Mar 22 dic" } } },
          { id: "w4", from: "50370000001", timestamp: "1766300003", type: "image", image: { id: "x" } },
        ],
      }),
    );
    expect(mensajes.map((m) => m.entrada)).toEqual([
      { tipo: "texto", texto: "Hola" },
      { tipo: "respuesta", id: "menu:agendar", titulo: "Agendar cita", via: "boton" },
      { tipo: "respuesta", id: "dia:2026-12-22", titulo: "Mar 22 dic", via: "lista" },
      { tipo: "otro" },
    ]);
    expect(mensajes[0].instante.toISOString()).toBe(new Date(1766300000 * 1000).toISOString());
  });

  it("lee estados de entrega e ignora lo que no es de WhatsApp", () => {
    expect(leerWebhook(envolver({ statuses: [{ id: "w9", status: "read" }] })).estados).toEqual([{ waMessageId: "w9", estado: "read" }]);
    expect(leerWebhook({ object: "page" })).toEqual({ mensajes: [], estados: [], ecos: [] });
    expect(leerWebhook(null)).toEqual({ mensajes: [], estados: [], ecos: [] });
    expect(leerWebhook(envolver({ messages: [{ id: "w1", from: "no-es-telefono", type: "text" }] })).mensajes).toEqual([]);
  });
});

describe("ecos del celular", () => {
  const ecosDe = (message_echoes: unknown[], field = "smb_message_echoes") =>
    leerWebhook({
      object: "whatsapp_business_account",
      entry: [{ changes: [{ field, value: { messaging_product: "whatsapp", message_echoes } }] }],
    });
  const base = { from: "50370000009", to: "50370000001", timestamp: "1766300000" };

  it("lee textos, fotos, ediciones y borrados", () => {
    const { ecos, mensajes } = ecosDe([
      { ...base, id: "e1", type: "text", text: { body: "Buenas tardes" } },
      { ...base, id: "e2", type: "image", image: { id: "x" } },
      { ...base, id: "e3", type: "edit", edit: { original_message_id: "e1", message: { type: "text", text: { body: "Buenos días" } } } },
      { ...base, id: "e4", type: "revoke", revoke: { original_message_id: "e1" } },
    ]);
    const instante = new Date(1766300000 * 1000);
    expect(mensajes).toEqual([]);
    expect(ecos).toEqual([
      { tipo: "mensaje", waMessageId: "e1", telefono: "50370000001", instante, texto: "Buenas tardes" },
      { tipo: "mensaje", waMessageId: "e2", telefono: "50370000001", instante, texto: null },
      { tipo: "edicion", waMessageId: "e1", texto: "Buenos días" },
      { tipo: "borrado", waMessageId: "e1" },
    ]);
  });

  it("ignora ecos incompletos, el historial y los contactos", () => {
    expect(ecosDe([{ ...base, type: "text" }, { ...base, id: "e5", to: "grupo", type: "text" }, { ...base, id: "e6", type: "revoke" }]).ecos).toEqual([]);
    expect(ecosDe([{ ...base, id: "e7", type: "text", text: { body: "x" } }], "history")).toEqual({ mensajes: [], estados: [], ecos: [] });
  });
});

describe("salidas hacia Meta", () => {
  it("recorta títulos y respeta los límites", () => {
    const cuerpo = aCuerpoMeta("50370000001", {
      tipo: "botones",
      texto: "¿Qué hacemos?",
      botones: [
        { id: "a", titulo: "Un título demasiado largo para un botón" },
        { id: "b", titulo: "B" },
        { id: "c", titulo: "C" },
        { id: "d", titulo: "D" },
      ],
    }) as { interactive: { action: { buttons: { reply: { title: string } }[] } } };
    expect(cuerpo.interactive.action.buttons).toHaveLength(3);
    expect(cuerpo.interactive.action.buttons[0].reply.title.length).toBeLessThanOrEqual(20);
  });

  it("las listas llevan como máximo 10 filas", () => {
    const filas = Array.from({ length: 12 }, (_, i) => ({ id: `f${i}`, titulo: `Fila ${i}` }));
    const cuerpo = aCuerpoMeta("50370000001", { tipo: "lista", texto: "Elige", boton: "Ver", filas }) as {
      interactive: { action: { sections: { rows: unknown[] }[] } };
    };
    expect(cuerpo.interactive.action.sections[0].rows).toHaveLength(10);
  });

  it("envía con el token y devuelve el id de Meta", async () => {
    const config = getWhatsAppConfig(env)!;
    const fetcher = vi.fn(async () => Response.json({ messages: [{ id: "wamid.1" }] }));
    await expect(enviarMensaje(config, "50370000001", { tipo: "texto", texto: "Hola" }, fetcher)).resolves.toBe("wamid.1");
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/123/messages");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-prueba");
  });

  it("un error de Meta no repite el contenido del mensaje", async () => {
    const config = getWhatsAppConfig(env)!;
    const fetcher = vi.fn(async () => new Response("detalle con texto del paciente", { status: 400 }));
    const error = await enviarMensaje(config, "50370000001", { tipo: "texto", texto: "Dato privado" }, fetcher).catch((e) => e);
    expect(error).toBeInstanceOf(WhatsAppError);
    expect(String(error.message)).not.toContain("privado");
  });
});
