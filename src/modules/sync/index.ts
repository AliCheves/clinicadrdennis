// Puerta única del módulo sync (ADR-0001): solo este módulo habla con Google Calendar.
export {
  calendarioDisponible,
  leerCambios,
  normalizarEvento,
  ocupacionDeCalendario,
  type CambioDeCalendario,
  type LecturaDeCambios,
} from "./calendario";
export { avisoValido, guardarSyncToken, leerEstadoSync, renovarCanal, tokenDeCanal, type EstadoSync } from "./estado";
export { armarTitulo, interpretarTitulo, telefonoE164, type TipoDeTitulo, type TituloInterpretado } from "./titulo";
export { CalendarClient, GoogleError, type Intervalo } from "@/lib/google";
