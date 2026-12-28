// Textos de los recordatorios (docs/architecture/infrastructure/reminders.md). Nada clínico (ADR-0009).
// El texto de las plantillas debe ser idéntico al aprobado por Meta: whatsapp-integration § Plantillas.
import type { Salida } from "@/lib/whatsapp";

export const IDIOMA_PLANTILLAS = "es";

type Plantilla = Extract<Salida, { tipo: "plantilla" }>;

export function plantillaDosDias(citaId: string, nombre: string, cuando: string): Plantilla {
  return {
    tipo: "plantilla",
    nombre: "recordatorio_2_dias",
    idioma: IDIOMA_PLANTILLAS,
    parametros: [nombre, cuando],
    botones: [`rec:confirmar:${citaId}`, `rec:reprogramar:${citaId}`, `rec:cancelar:${citaId}`],
    resumen: `Recordatorio: ${nombre} tiene cita en el consultorio el ${cuando}. Por favor confirma si asistirá.`,
  };
}

export function plantillaMismoDia(citaId: string, nombre: string, cuando: string): Plantilla {
  return {
    tipo: "plantilla",
    nombre: "recordatorio_dia_cita",
    idioma: IDIOMA_PLANTILLAS,
    parametros: [nombre, cuando],
    botones: [`rec:confirmar:${citaId}`, `rec:cancelar:${citaId}`],
    resumen: `Te esperamos: la cita de ${nombre} es el ${cuando}. Si no podrá asistir, avísanos con el botón.`,
  };
}

export function plantillaCaso(motivo: string): Plantilla {
  return {
    tipo: "plantilla",
    nombre: "aviso_caso_pendiente",
    idioma: IDIOMA_PLANTILLAS,
    parametros: [motivo],
    botones: [],
    resumen: `Hay un caso pendiente en el panel: ${motivo}. Entra al panel para atenderlo.`,
  };
}

const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function correoRecordatorio(nombre: string, cuando: string): { asunto: string; texto: string; html: string } {
  const parrafos = [
    `Te recordamos que ${nombre} tiene cita en el consultorio el ${cuando}.`,
    "Para confirmar, cambiar o cancelar la cita, responde al recordatorio que te enviamos por WhatsApp.",
    "Los cambios se aceptan hasta 24 horas antes de la cita.",
  ];
  return {
    asunto: "Recordatorio de tu cita",
    texto: parrafos.join("\n\n"),
    html: parrafos.map((p) => `<p>${escapar(p)}</p>`).join(""),
  };
}
