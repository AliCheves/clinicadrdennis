// Textos del panel del doctor y la secretaria. Sin datos de pacientes ni del consultorio.

import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];

export const panel = {
  titulo: "Panel del consultorio",
  cargando: "Cargando…",
  cerrarSesion: "Cerrar sesión",
  navegacion: "Secciones del panel",
  avisoDemo: "Datos de demostración: todos los pacientes son ficticios.",
  login: {
    titulo: "Entrar al panel",
    descripcion: "Acceso solo para el personal del consultorio.",
    correo: "Correo",
    contrasena: "Contraseña",
    entrar: "Entrar",
    entrando: "Entrando…",
    errorCredenciales: "Correo o contraseña incorrectos.",
    errorSinRol: "Esta cuenta no tiene acceso al panel.",
  },
  dosPasos: {
    titulo: "Verificar que es usted",
    descripcion: "Escriba el código de 6 dígitos que muestra su aplicación de códigos.",
    inscribir:
      "Para proteger los datos de los pacientes, el panel pide un código además de la contraseña. Necesita una aplicación de códigos en su teléfono, como Google Authenticator.",
    empezar: "Configurar ahora",
    escanear: "Escanee este código con la aplicación y escriba los 6 dígitos que aparecen.",
    qr: "Código QR para la aplicación de códigos",
    clave: "¿No puede escanear? Escriba esta clave en la aplicación:",
    codigo: "Código de 6 dígitos",
    verificar: "Verificar",
    verificando: "Verificando…",
    salir: "Usar otra cuenta",
    errorCodigo: "El código no es correcto o ya venció. Escriba el que aparece ahora.",
    errorInscribir: "No se pudo iniciar la configuración. Intente de nuevo.",
  },
  semana: {
    titulo: "Esta semana",
    descripcion: "Pacientes citados por día.",
    sinCitas: "Sin citas",
    sinConsulta: "Sin consulta",
    total: "Citas en la semana",
  },
  agenda: {
    titulo: "Agenda",
    descripcion: "Horario de consulta y citas de la semana. Solo lectura en esta etapa.",
    libre: "Libre",
    sinConsulta: "Sin consulta",
    sinVincular: "Sin vincular",
    fueraDeHorario: "Fuera del horario",
  },
  semanaNav: {
    anterior: "Semana anterior",
    siguiente: "Semana siguiente",
    actual: "Hoy",
  },
  casos: {
    titulo: "Casos pendientes",
    descripcion: "Conversaciones que el asistente no pudo resolver.",
    vacio: "No hay casos en este estado.",
    asignado: "Asignado a",
    sinAsignar: "Sin asignar",
    asignarme: "Asignarme",
    marcar: "Marcar como",
    abierto: "Abierto",
    filtros: "Filtrar por estado",
    todos: "Todos",
    verConversacion: "Ver conversación",
  },
  sinVincular: {
    titulo: "Sin vincular",
    descripcion:
      "Citas de Google Calendar que no se pudieron asociar a un paciente. No reciben recordatorios hasta completarlas.",
    vacio: "No hay citas sin vincular.",
    tituloEvento: "Título en Calendar",
  },
  pacientes: {
    titulo: "Pacientes",
    descripcion: "Busca por nombre o teléfono.",
    buscar: "Buscar",
    placeholder: "Nombre o teléfono",
    vacio: "No hay pacientes que coincidan.",
    sinBusqueda: "Escribe al menos 2 caracteres para buscar.",
    telefono: "Teléfono",
    correo: "Correo",
    nacimiento: "Fecha de nacimiento",
    dui: "DUI",
    duiRegistrado: "Registrado",
    duiNoRegistrado: "No registrado",
    verDui: "Ver DUI",
    duiAviso: "Ver el DUI queda registrado en la auditoría.",
    proximas: "Próximas citas",
    historial: "Citas anteriores",
    sinCitas: "Sin citas",
    volver: "Volver a pacientes",
    noEncontrado: "Paciente no encontrado.",
    sinDato: "—",
  },
  conversaciones: {
    titulo: "Conversaciones",
    descripcion: "Bandeja de WhatsApp del consultorio. Mientras usted responde una conversación, el asistente no contesta en ella. Vuelve a contestar 24 horas después de la última respuesta del consultorio, si no hay un caso abierto.",
    vacio: "No hay conversaciones.",
    elegir: "Elige una conversación para ver los mensajes.",
    necesitaPersona: "Necesita atención",
    bot: "Asistente",
    celular: "Consultorio (celular)",
    celularOmitido: "Mensaje enviado desde el celular. No se muestra aquí.",
    paciente: "Paciente",
    sinPaciente: "Número sin paciente registrado",
    mensajeOmitido: "Dato personal: no se guarda en el historial.",
    responder: "Responder",
    escribir: "Escriba la respuesta",
    enviar: "Enviar",
    enviando: "Enviando…",
    devolver: "Devolver al asistente",
    devolverAyuda: "El asistente vuelve a contestar en esta conversación y se cierran sus casos abiertos.",
    ventanaCerrada:
      "Pasaron más de 24 horas desde el último mensaje del paciente. WhatsApp solo permite escribirle con una plantilla aprobada, que llega con los recordatorios.",
    errores: {
      vacio: "Escriba un mensaje.",
      ventana_cerrada: "Pasaron más de 24 horas desde el último mensaje del paciente.",
      sin_whatsapp: "WhatsApp todavía no está conectado.",
      no_encontrada: "No se encontró la conversación.",
      error_envio: "WhatsApp no aceptó el mensaje. Intente de nuevo.",
      error: "No se pudo enviar el mensaje.",
    },
  },
} as const;

export type IconoNav = "semana" | "agenda" | "casos" | "sinVincular" | "pacientes" | "conversaciones";

export const navegacion: { href: string; etiqueta: string; icono: IconoNav; roles: Enums["staff_role"][] }[] = [
  { href: "/panel/semana", etiqueta: "Esta semana", icono: "semana", roles: ["doctor"] },
  { href: "/panel/agenda", etiqueta: "Agenda", icono: "agenda", roles: ["doctor", "secretaria"] },
  { href: "/panel/casos", etiqueta: "Casos", icono: "casos", roles: ["doctor", "secretaria"] },
  { href: "/panel/sin-vincular", etiqueta: "Sin vincular", icono: "sinVincular", roles: ["doctor", "secretaria"] },
  { href: "/panel/pacientes", etiqueta: "Pacientes", icono: "pacientes", roles: ["doctor", "secretaria"] },
  { href: "/panel/conversaciones", etiqueta: "Conversaciones", icono: "conversaciones", roles: ["doctor", "secretaria"] },
];

export const rolEtiqueta: Record<Enums["staff_role"], string> = {
  doctor: "Doctor",
  secretaria: "Secretaria",
};

export const estadoCita: Record<Enums["appointment_status"], string> = {
  programada: "Programada",
  confirmada: "Confirmada",
  cancelada: "Cancelada",
  completada: "Atendida",
  no_asistio: "No asistió",
};

export const estadoCaso: Record<Enums["handoff_status"], string> = {
  abierto: "Abierto",
  en_curso: "En curso",
  resuelto: "Resuelto",
};

export const origenCita: Record<Enums["appointment_source"], string> = {
  bot: "Asistente",
  calendario_manual: "Calendar",
  panel: "Panel",
};
