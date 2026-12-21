// Autenticación de los endpoints internos: Authorization: Bearer <CRON_SECRET> (ADR-0002).
import { timingSafeEqual } from "node:crypto";

export function cronSecret(): string | null {
  return process.env.CRON_SECRET || null;
}

export function cronAutorizado(request: Request, secreto: string | null = cronSecret()): boolean {
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const a = Buffer.from(recibido);
  const b = Buffer.from(`Bearer ${secreto}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
