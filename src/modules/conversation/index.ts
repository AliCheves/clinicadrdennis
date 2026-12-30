// Puerta única del módulo conversation (ADR-0001): bot de WhatsApp, casos pendientes y bandeja.
export {
  ESTADOS_CASO,
  asignarCaso,
  cambiarEstadoCaso,
  listarCasos,
  listarConversaciones,
  listarPersonal,
  mensajesDe,
  type Caso,
  type ConversacionResumen,
  type EstadoCaso,
  type Mensaje,
  type Personal,
} from "./queries";
export { abrirCasoDeTelefono, registrarPlantilla } from "./casos";
export { avanzar, bienvenida, esEstadoBot, type ContextoBot, type EstadoBot, type Paso, type Servicios } from "./bot/maquina";
export { crearServicios, procesarMensaje, registrarEstados, type Dependencias, type Enviar, type ResultadoProceso } from "./procesar";
export { HORAS_DE_PAUSA, procesarEco } from "./ecos";
export { VENTANA_HORAS, devolverAlBot, responderComoPersonal, ventanaAbierta, type ResultadoRespuesta } from "./bandeja";
