// Configuración de Google Calendar desde variables de entorno. Las credenciales son del doctor
// (fase-1-auditoria §10, decisión 8) y nunca van al repositorio.

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  calendarId: string;
};

type Env = Record<string, string | undefined>;

export function getGoogleConfig(env: Env = process.env): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  const refreshToken = env.GOOGLE_REFRESH_TOKEN;
  const calendarId = env.GOOGLE_CALENDAR_ID;
  if (!clientId || !clientSecret || !refreshToken || !calendarId) return null;
  return { clientId, clientSecret, refreshToken, calendarId };
}
