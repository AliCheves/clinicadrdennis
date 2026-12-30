// Webhook de la Cloud API de WhatsApp (whatsapp-integration § Interfaz, fase-1-auditoria §2).
// GET: verificación inicial. POST: eventos firmados; responde 200 de inmediato y procesa después.

import { after } from "next/server";
import { firmaValida, getWhatsAppConfig, leerWebhook } from "@/lib/whatsapp";
import { createServiceSupabase, getServiceConfig } from "@/lib/supabase/servicio";
import { procesarEco, procesarMensaje, registrarEstados } from "@/modules/conversation";
import { calendarioDisponible } from "@/modules/sync";

const noExiste = () => new Response("Not found", { status: 404 });

function enlacePrivacidad(): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://drdennisflores.com";
  return `${base.replace(/\/$/, "")}/privacidad`;
}

export async function GET(request: Request) {
  const config = getWhatsAppConfig();
  if (!config) return noExiste();
  const q = new URL(request.url).searchParams;
  if (q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === config.verifyToken) {
    return new Response(q.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const config = getWhatsAppConfig();
  if (!config || !getServiceConfig()) return noExiste();

  const cuerpo = await request.text();
  if (!firmaValida(cuerpo, request.headers.get("x-hub-signature-256"), config.appSecret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  let datos: unknown;
  try {
    datos = JSON.parse(cuerpo);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const { mensajes, estados, ecos } = leerWebhook(datos);

  after(async () => {
    const db = createServiceSupabase();
    const deps = { db, cal: calendarioDisponible(), config, enlacePrivacidad: enlacePrivacidad() };
    // Primero los ecos: si la secretaria ya contestó desde el celular, el bot no se mete.
    for (const eco of ecos) {
      try {
        await procesarEco(db, eco);
      } catch {
        console.error("whatsapp: no se pudo registrar un mensaje del celular");
      }
    }
    for (const m of mensajes) {
      try {
        await procesarMensaje(deps, m);
      } catch (e) {
        // Sin contenido del mensaje ni teléfono en los logs (security-and-privacy § Fronteras).
        console.error("whatsapp: no se pudo procesar un mensaje", e instanceof Error ? e.name : "error");
      }
    }
    if (estados.length > 0) {
      try {
        await registrarEstados(db, estados);
      } catch {
        console.error("whatsapp: no se pudieron registrar estados de entrega");
      }
    }
  });

  return new Response("ok", { status: 200 });
}
