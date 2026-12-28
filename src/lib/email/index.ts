// Capa única hacia Resend (solo servidor). La clave vive en variables de entorno.

export type CorreoConfig = { apiKey: string; remitente: string };
export type Correo = { para: string; asunto: string; texto: string; html: string; claveIdempotencia: string };

export class CorreoError extends Error {
  constructor(readonly status: number) {
    super(`Resend respondió ${status} al enviar un correo`);
    this.name = "CorreoError";
  }
}

export function getCorreoConfig(env: Record<string, string | undefined> = process.env): CorreoConfig | null {
  const apiKey = env.RESEND_API_KEY;
  const remitente = env.RESEND_FROM_EMAIL;
  return apiKey && remitente ? { apiKey, remitente } : null;
}

export async function enviarCorreo(config: CorreoConfig, correo: Correo, fetcher: typeof fetch = fetch): Promise<string | null> {
  const res = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": correo.claveIdempotencia,
    },
    body: JSON.stringify({
      from: config.remitente,
      to: [correo.para],
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
    }),
  });
  // Solo el código: la respuesta puede repetir la dirección del paciente.
  if (!res.ok) throw new CorreoError(res.status);
  const datos = (await res.json().catch(() => null)) as { id?: string } | null;
  return datos?.id ?? null;
}
