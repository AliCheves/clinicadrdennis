// Textos del bot de WhatsApp (fase-1-auditoria §3). Nada clínico (ADR-0009): solo fecha, hora,
// tipo de cita y nombre. Sin datos del consultorio que no estén confirmados (AGENTS.md, regla 9).

export const VERSION_CONSENTIMIENTO = "privacidad-2026-10-20";

export const bot = {
  saludo:
    "Hola, soy el asistente de citas del consultorio. Puedo agendar tu cita, mostrarte la que ya tienes o pasarte con la clínica.",
  menuBotones: { agendar: "Agendar cita", miCita: "Mi cita", clinica: "Hablar con clínica" },
  volverMenu: "Menú",

  elegirPaciente: "¿Para quién es la cita?",
  elegirPacienteBoton: "Elegir paciente",
  otraPersona: "Otra persona",
  yaTieneCita: (nombre: string, cuando: string) =>
    `${nombre} ya tiene una cita: ${cuando}\n\nPara cambiarla, elige "Mi cita" en el menú.`,

  consentimiento: (enlace: string) =>
    `Antes de agendar necesito unos datos del paciente: nombre, fecha de nacimiento, correo (opcional) y DUI. Los usamos solo para gestionar sus citas, como explica el aviso de privacidad: ${enlace}\n\n¿Aceptas?`,
  consentimientoBotones: { si: "Acepto", no: "No acepto" },
  sinConsentimiento:
    "Entendido, no guardé ningún dato. Sin estos datos no puedo agendar por aquí, pero la clínica puede ayudarte.",

  pedirNombre: "Escribe el nombre completo del paciente (nombre y apellido).",
  nombreInvalido: "No pude leer el nombre. Escribe nombre y apellido, solo con letras.",
  pedirNacimiento: "Escribe la fecha de nacimiento del paciente con día, mes y año, por ejemplo 31/12/1975.",
  nacimientoInvalido: "No pude leer la fecha. Escríbela con día, mes y año, por ejemplo 31/12/1975.",
  pedirCorreo: "Si el paciente tiene correo, escríbelo para enviarle también los recordatorios. Si no, toca el botón.",
  sinCorreo: "No tiene correo",
  correoInvalido: "Ese correo no parece válido. Escríbelo de nuevo o toca el botón.",
  pedirDui:
    "Por último, escribe el DUI del paciente (9 dígitos). Se guarda cifrado. Si el paciente no tiene DUI, toca el botón.",
  sinDui: "No tiene DUI",
  duiInvalido: "El DUI debe tener 9 dígitos, así: 01234567-8. Escríbelo de nuevo o toca el botón.",
  duiDuplicado:
    "Ya tenemos un registro con ese DUI. Para cuidar los datos del paciente, la clínica revisará tu caso y te escribirá por este chat.",
  registroError: "No pude guardar los datos en este momento. Intenta de nuevo más tarde o habla con la clínica.",

  elegirTipo: (nombre: string) => `¿Qué tipo de cita necesita ${nombre}?`,
  elegirDia: "Elige el día. Te muestro los próximos días con horas libres.",
  elegirDiaBoton: "Ver días",
  horasLibres: (n: number) => (n === 1 ? "1 hora libre" : `${n} horas libres`),
  sinDias: "No encontré horas libres en las próximas dos semanas. La clínica puede ayudarte a buscar un espacio.",
  diaSinHoras: "Ese día ya no tiene horas libres. Elige otro.",
  elegirHora: (dia: string) => `Horas libres el ${dia}:`,
  elegirHoraBoton: "Ver horas",
  agendaNoDisponible: "No puedo ver la agenda en este momento. Intenta más tarde o habla con la clínica.",

  confirmar: (nombre: string, tipo: string, cuando: string) => `Revisa la cita:\n\n${nombre}\n${tipo}\n${cuando}\n\n¿La confirmo?`,
  confirmarBotones: { si: "Confirmar", cambiar: "Cambiar hora" },
  horaOcupada: "Esa hora se acaba de ocupar. Elige otra.",
  agendada: (nombre: string, tipo: string, cuando: string) =>
    `Listo, quedó agendada la cita de ${nombre} (${tipo}):\n${cuando}\n\nSi necesitas cambiarla, escribe "menú" y elige "Mi cita".`,
  reprogramada: (nombre: string, cuando: string) => `Listo, la nueva cita de ${nombre} es el ${cuando}`,
  reservaError: "No pude confirmar la cita en este momento. Intenta de nuevo o habla con la clínica.",

  sinCitas: "No tienes citas próximas.",
  elegirCita: "Tienes varias citas. ¿Cuál quieres ver?",
  elegirCitaBoton: "Ver citas",
  detalleCita: (nombre: string, tipo: string, cuando: string) => `Cita de ${nombre}\n${tipo}\n${cuando}`,
  miCitaBotones: { reprogramar: "Reprogramar", cancelar: "Cancelar cita" },
  menosDe24h:
    "Faltan menos de 24 horas para la cita, así que el cambio lo hace la clínica. Ya les avisé y te escribirán por este chat.",
  confirmarCancelacion: (cuando: string) => `¿Seguro que quieres cancelar la cita del ${cuando}?`,
  cancelarBotones: { si: "Sí, cancelar", no: "No" },
  cancelada: "La cita quedó cancelada. Si quieres otra, escribe \"menú\".",
  cancelacionError: "No pude cancelar la cita. Ya avisé a la clínica para que te ayude.",

  confirmada: (nombre: string, cuando: string) => `Gracias, quedó confirmada la cita de ${nombre}: ${cuando}`,
  confirmacionError: "No pude registrar la confirmación en este momento. Intenta de nuevo más tarde.",
  citaNoVigente: "Esa cita ya cambió o ya no está activa.",

  conClinica: "Listo, avisé a la clínica. Te responderán por este mismo chat en horario de atención.",
  noEntendi: "No entendí tu mensaje. Usa los botones, por favor.",
  soloTexto: "Por ahora solo puedo leer texto y botones.",
} as const;

// Motivos de los casos pendientes (se ven en el panel). Operativos, nunca clínicos.
export const motivosCaso = {
  pidioClinica: "El paciente pidió hablar con la clínica",
  noEntendio: "El bot no entendió dos mensajes seguidos",
  duiDuplicado: "Registro nuevo con un DUI que ya existe",
  menosDe24h: "Cambio de cita con menos de 24 horas",
  cancelacionFallida: "No se pudo cancelar la cita automáticamente",
  reprogramacionIncompleta: "Se agendó la nueva cita pero no se pudo cancelar la anterior",
  sinConsentimiento: "El paciente no aceptó el aviso de privacidad",
} as const;

// Lleva nombre y hora: un mismo teléfono puede tener varios pacientes y varias citas.
export const motivoSinRespuesta = (nombre: string, cuando: string) =>
  `Sin confirmar tras el recordatorio, conviene llamar: ${nombre}, ${cuando}`;
