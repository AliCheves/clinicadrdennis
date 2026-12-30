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

// Lo que la secretaria hace en la app de WhatsApp Business del mismo número (coexistencia, ADR-0015).
// `texto: null` es un mensaje sin texto (foto, documento).
export type Eco =
  | { tipo: "mensaje"; waMessageId: string; telefono: string; instante: Date; texto: string | null }
  | { tipo: "edicion"; waMessageId: string; texto: string | null }
  | { tipo: "borrado"; waMessageId: string };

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

const textoDe = (m: Obj): string | null => (m.type === "text" && esObj(m.text) ? texto(m.text.body) : null);

function instanteDe(m: Obj): Date {
  const ts = Number(texto(m.timestamp));
  return Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : new Date();
}

function leerEco(m: Obj): Eco | null {
  if (m.type === "revoke" || m.type === "edit") {
    const detalle = m[m.type];
    const original = esObj(detalle) ? texto(detalle.original_message_id) : null;
    if (!esObj(detalle) || !original) return null;
    if (m.type === "revoke") return { tipo: "borrado", waMessageId: original };
    return { tipo: "edicion", waMessageId: original, texto: esObj(detalle.message) ? textoDe(detalle.message) : null };
  }
  const id = texto(m.id);
  const para = texto(m.to);
  if (!id || !para || !/^\d{8,15}$/.test(para)) return null;
  return { tipo: "mensaje", waMessageId: id, telefono: para, instante: instanteDe(m), texto: textoDe(m) };
}

export type Webhook = { mensajes: MensajeEntrante[]; estados: EstadoDeEntrega[]; ecos: Eco[] };

// `history` y `smb_app_state_sync` se ignoran a propósito: no se copian chats viejos ni contactos (ADR-0018).
export function leerWebhook(cuerpo: unknown): Webhook {
  const mensajes: MensajeEntrante[] = [];
  const estados: EstadoDeEntrega[] = [];
  const ecos: Eco[] = [];
  if (!esObj(cuerpo) || cuerpo.object !== "whatsapp_business_account") return { mensajes, estados, ecos };

  for (const entry of lista(cuerpo.entry)) {
    if (!esObj(entry)) continue;
    for (const change of lista(entry.changes)) {
      if (!esObj(change) || !esObj(change.value)) continue;
      if (change.field === "smb_message_echoes") {
        for (const m of lista(change.value.message_echoes)) {
          const eco = esObj(m) ? leerEco(m) : null;
          if (eco) ecos.push(eco);
        }
        continue;
      }
      if (change.field !== "messages") continue;
      for (const m of lista(change.value.messages)) {
        if (!esObj(m)) continue;
        const id = texto(m.id);
        const de = texto(m.from);
        if (!id || !de || !/^\d{8,15}$/.test(de)) continue;
        mensajes.push({
          waMessageId: id,
          telefono: de,
          instante: instanteDe(m),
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
  return { mensajes, estados, ecos };
}
