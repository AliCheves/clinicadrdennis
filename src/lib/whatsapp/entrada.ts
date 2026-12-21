// Lee el cuerpo del webhook de Meta y lo convierte en entradas simples para el bot.
// Solo se usan los campos que el bot necesita; el resto se ignora.

export type Entrada =
  | { tipo: "texto"; texto: string }
  | { tipo: "respuesta"; id: string; titulo: string; via: "boton" | "lista" }
  | { tipo: "otro" };

export type MensajeEntrante = {
  waMessageId: string;
  telefono: string; // E.164 sin "+", como lo manda Meta
  instante: Date;
  entrada: Entrada;
};

export type EstadoDeEntrega = {
  waMessageId: string;
  estado: string;
};

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown): string | null => (typeof v === "string" ? v : null);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function leerEntrada(m: Obj): Entrada {
  if (m.type === "text" && esObj(m.text)) {
    return { tipo: "texto", texto: texto(m.text.body) ?? "" };
  }
  if (m.type === "interactive" && esObj(m.interactive)) {
    const i = m.interactive;
    if (i.type === "button_reply" && esObj(i.button_reply)) {
      const id = texto(i.button_reply.id);
      if (id) return { tipo: "respuesta", id, titulo: texto(i.button_reply.title) ?? "", via: "boton" };
    }
    if (i.type === "list_reply" && esObj(i.list_reply)) {
      const id = texto(i.list_reply.id);
      if (id) return { tipo: "respuesta", id, titulo: texto(i.list_reply.title) ?? "", via: "lista" };
    }
  }
  // Botón de plantilla (respuesta rápida)
  if (m.type === "button" && esObj(m.button)) {
    const id = texto(m.button.payload);
    if (id) return { tipo: "respuesta", id, titulo: texto(m.button.text) ?? "", via: "boton" };
  }
  return { tipo: "otro" };
}

export function leerWebhook(cuerpo: unknown): { mensajes: MensajeEntrante[]; estados: EstadoDeEntrega[] } {
  const mensajes: MensajeEntrante[] = [];
  const estados: EstadoDeEntrega[] = [];
  if (!esObj(cuerpo) || cuerpo.object !== "whatsapp_business_account") return { mensajes, estados };

  for (const entry of lista(cuerpo.entry)) {
    if (!esObj(entry)) continue;
    for (const change of lista(entry.changes)) {
      if (!esObj(change) || change.field !== "messages" || !esObj(change.value)) continue;
      for (const m of lista(change.value.messages)) {
        if (!esObj(m)) continue;
        const id = texto(m.id);
        const de = texto(m.from);
        const ts = Number(texto(m.timestamp));
        if (!id || !de || !/^\d{8,15}$/.test(de)) continue;
        mensajes.push({
          waMessageId: id,
          telefono: de,
          instante: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : new Date(),
          entrada: leerEntrada(m),
        });
      }
      for (const s of lista(change.value.statuses)) {
        if (!esObj(s)) continue;
        const id = texto(s.id);
        const estado = texto(s.status);
        if (id && estado) estados.push({ waMessageId: id, estado });
      }
    }
  }
  return { mensajes, estados };
}
