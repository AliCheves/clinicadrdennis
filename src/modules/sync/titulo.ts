// Título de un evento agendado a mano por la secretaria: "Nombre · Teléfono · Tipo"
// (google-calendar-sync § Cita hecha a mano). Ejemplo ficticio: "Paciente de Prueba · 7000-0000 · Control".
// Se acepta "·", "|" o " - " como separador y teléfonos de El Salvador con o sin 503.

export type TipoDeTitulo = "primera_vez" | "control";

export type TituloInterpretado = {
  nombre: string | null;
  telefono: string | null; // E.164 con "+"
  tipo: TipoDeTitulo | null;
};

export function telefonoE164(texto: string): string | null {
  const digitos = texto.replace(/\D/g, "");
  if (/^[267]\d{7}$/.test(digitos)) return `+503${digitos}`;
  if (/^503[267]\d{7}$/.test(digitos)) return `+${digitos}`;
  if (texto.trim().startsWith("+") && /^[1-9]\d{7,14}$/.test(digitos)) return `+${digitos}`;
  return null;
}

function tipoDe(texto: string): TipoDeTitulo | null {
  const t = texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
  if (/^(primera( vez)?|nuevo|nueva|1a vez|1ra vez)$/.test(t)) return "primera_vez";
  if (/^(control|seguimiento|cita de control)$/.test(t)) return "control";
  return null;
}

export function interpretarTitulo(titulo: string | null): TituloInterpretado {
  if (!titulo) return { nombre: null, telefono: null, tipo: null };
  const partes = titulo
    .split(/\s*[·|]\s*|\s+-\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  let nombre: string | null = null;
  let telefono: string | null = null;
  let tipo: TipoDeTitulo | null = null;
  for (const parte of partes) {
    if (!telefono) {
      const tel = telefonoE164(parte);
      if (tel) {
        telefono = tel;
        continue;
      }
    }
    if (!tipo) {
      const t = tipoDe(parte);
      if (t) {
        tipo = t;
        continue;
      }
    }
    if (!nombre && /\p{L}/u.test(parte)) nombre = parte;
  }
  return { nombre, telefono, tipo };
}

export function armarTitulo(nombre: string, telefonoE164Valor: string, tipo: TipoDeTitulo): string {
  const local = telefonoE164Valor.startsWith("+503") ? telefonoE164Valor.slice(4) : telefonoE164Valor;
  const tel = /^\d{8}$/.test(local) ? `${local.slice(0, 4)}-${local.slice(4)}` : local;
  return `${nombre} · ${tel} · ${tipo === "primera_vez" ? "Primera vez" : "Control"}`;
}
