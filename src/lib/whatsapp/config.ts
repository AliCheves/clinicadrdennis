// Configuración de WhatsApp desde variables de entorno. Sin ellas, el webhook no existe (404).

export type WhatsAppConfig = {
  accessToken: string;
  phoneNumberId: string;
  appSecret: string;
  verifyToken: string;
  graphVersion: string;
  botActivo: boolean;
  // Si hay lista, el bot solo responde a estos teléfonos (E.164 sin "+"). Hasta el piloto, los de Alí.
  numerosDePrueba: string[] | null;
};

type Env = Record<string, string | undefined>;

export function getWhatsAppConfig(env: Env = process.env): WhatsAppConfig | null {
  const accessToken = env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  const appSecret = env.WHATSAPP_APP_SECRET;
  const verifyToken = env.WHATSAPP_VERIFY_TOKEN;
  if (!accessToken || !phoneNumberId || !appSecret || !verifyToken) return null;
  const lista = (env.WHATSAPP_TEST_NUMBERS ?? "")
    .split(",")
    .map((n) => n.replace(/\D/g, ""))
    .filter(Boolean);
  return {
    accessToken,
    phoneNumberId,
    appSecret,
    verifyToken,
    // verify: versión vigente de la Graph API antes del piloto.
    graphVersion: env.WHATSAPP_GRAPH_VERSION || "v23.0",
    botActivo: env.BOT_ENABLED === "1",
    numerosDePrueba: lista.length > 0 ? lista : null,
  };
}

// ¿Puede el bot contestarle a este teléfono? (barreras antes del piloto, fase-1-auditoria §8)
export function puedeResponder(config: WhatsAppConfig, telefono: string): boolean {
  if (!config.botActivo) return false;
  if (!config.numerosDePrueba) return true;
  return config.numerosDePrueba.includes(telefono.replace(/\D/g, ""));
}
