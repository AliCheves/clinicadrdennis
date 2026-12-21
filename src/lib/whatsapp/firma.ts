// Firma del webhook de Meta: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(cuerpo crudo, app secret).
// Se compara en tiempo constante. Sin firma válida no se procesa nada (fase-1-auditoria §2).

import { createHmac, timingSafeEqual } from "node:crypto";

export function firmaValida(cuerpo: string, encabezado: string | null, secreto: string): boolean {
  if (!encabezado || !secreto) return false;
  const [algoritmo, recibida] = encabezado.split("=", 2);
  if (algoritmo !== "sha256" || !recibida || !/^[0-9a-f]{64}$/i.test(recibida)) return false;
  const esperada = createHmac("sha256", secreto).update(cuerpo, "utf8").digest();
  const dada = Buffer.from(recibida, "hex");
  return dada.length === esperada.length && timingSafeEqual(dada, esperada);
}

export function firmar(cuerpo: string, secreto: string): string {
  return `sha256=${createHmac("sha256", secreto).update(cuerpo, "utf8").digest("hex")}`;
}
