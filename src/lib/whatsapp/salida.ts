// Mensajes que el bot o la secretaria envían, y su forma en la Cloud API de Meta.
// Límites de los mensajes interactivos: 3 botones (título ≤ 20), 10 filas (título ≤ 24, descripción ≤ 72).
// verify: límites contra la documentación vigente de Meta.

export type Boton = { id: string; titulo: string };
export type Fila = { id: string; titulo: string; descripcion?: string };

export type Salida =
  | { tipo: "texto"; texto: string }
  | { tipo: "botones"; texto: string; botones: Boton[] }
  | { tipo: "lista"; texto: string; boton: string; filas: Fila[] }
  // Plantilla aprobada por Meta: lo único que se puede enviar fuera de la ventana de 24 horas.
  // `botones` son los payloads de las respuestas rápidas, en el orden de la plantilla.
  | { tipo: "plantilla"; nombre: string; idioma: string; parametros: string[]; botones: string[]; resumen: string };

export const LIMITES = {
  botones: 3,
  tituloBoton: 20,
  filas: 10,
  tituloFila: 24,
  descripcionFila: 72,
  botonLista: 20,
  cuerpo: 1024,
} as const;

const recortar = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

// Convierte una salida en el cuerpo JSON de POST /{phone-number-id}/messages.
export function aCuerpoMeta(telefono: string, salida: Salida): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to: telefono };
  if (salida.tipo === "texto") {
    return { ...base, type: "text", text: { body: recortar(salida.texto, 4096), preview_url: false } };
  }
  if (salida.tipo === "plantilla") {
    return {
      ...base,
      type: "template",
      template: {
        name: salida.nombre,
        language: { code: salida.idioma },
        components: [
          {
            type: "body",
            // Meta rechaza saltos de línea y espacios repetidos en los parámetros.
            parameters: salida.parametros.map((p) => ({ type: "text", text: p.replace(/\s+/g, " ").trim() })),
          },
          ...salida.botones.map((payload, i) => ({
            type: "button",
            sub_type: "quick_reply",
            index: String(i),
            parameters: [{ type: "payload", payload }],
          })),
        ],
      },
    };
  }
  if (salida.tipo === "botones") {
    return {
      ...base,
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: recortar(salida.texto, LIMITES.cuerpo) },
        action: {
          buttons: salida.botones.slice(0, LIMITES.botones).map((b) => ({
            type: "reply",
            reply: { id: b.id, title: recortar(b.titulo, LIMITES.tituloBoton) },
          })),
        },
      },
    };
  }
  return {
    ...base,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: recortar(salida.texto, LIMITES.cuerpo) },
      action: {
        button: recortar(salida.boton, LIMITES.botonLista),
        sections: [
          {
            title: recortar(salida.boton, 24),
            rows: salida.filas.slice(0, LIMITES.filas).map((f) => ({
              id: f.id,
              title: recortar(f.titulo, LIMITES.tituloFila),
              ...(f.descripcion ? { description: recortar(f.descripcion, LIMITES.descripcionFila) } : {}),
            })),
          },
        ],
      },
    },
  };
}

// Texto que se guarda en `messages.body` para una salida (sin datos sensibles: el bot no los escribe).
export function resumenDeSalida(salida: Salida): string {
  if (salida.tipo === "texto") return salida.texto;
  if (salida.tipo === "plantilla") return salida.resumen;
  if (salida.tipo === "botones") return `${salida.texto}\n[${salida.botones.map((b) => b.titulo).join(" | ")}]`;
  return `${salida.texto}\n[Lista: ${salida.filas.map((f) => f.titulo).join(" | ")}]`;
}

export function tipoDeSalida(salida: Salida): "texto" | "boton" | "lista" | "plantilla" {
  if (salida.tipo === "plantilla") return "plantilla";
  return salida.tipo === "texto" ? "texto" : salida.tipo === "botones" ? "boton" : "lista";
}
