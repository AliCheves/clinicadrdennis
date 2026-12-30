// Capa única hacia la Cloud API de WhatsApp (solo servidor).
export { enviarMensaje, WhatsAppError } from "./cliente";
export { getWhatsAppConfig, puedeResponder, type WhatsAppConfig } from "./config";
export { leerWebhook, type Eco, type Entrada, type EstadoDeEntrega, type MensajeEntrante } from "./entrada";
export { firmaValida, firmar } from "./firma";
export { LIMITES, aCuerpoMeta, resumenDeSalida, tipoDeSalida, type Boton, type Fila, type Salida } from "./salida";
