// Único punto que habla con la Cloud API de Meta (whatsapp-integration § Fronteras).
// El token vive solo en variables de entorno y nunca se escribe en logs.

import type { WhatsAppConfig } from "./config";
import { aCuerpoMeta, type Salida } from "./salida";

export class WhatsAppError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "WhatsAppError";
  }
}

type Fetch = typeof fetch;

export async function enviarMensaje(
  config: WhatsAppConfig,
  telefono: string,
  salida: Salida,
  fetcher: Fetch = fetch,
): Promise<string | null> {
  const url = `https://graph.facebook.com/${config.graphVersion}/${config.phoneNumberId}/messages`;
  const res = await fetcher(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(aCuerpoMeta(telefono, salida)),
  });
  if (!res.ok) {
    // Solo el código: la respuesta de Meta puede repetir el contenido del mensaje.
    throw new WhatsAppError(`Meta respondió ${res.status} al enviar un mensaje`, res.status);
  }
  const datos = (await res.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
  return datos?.messages?.[0]?.id ?? null;
}
