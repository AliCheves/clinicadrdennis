// Puerta única del módulo reminders (ADR-0001): recordatorios por WhatsApp y correo.
export { ejecutarRecordatorios, recordatoriosActivos, type DepsRecordatorios, type ResumenRecordatorios } from "./ejecutar";
export { HORAS_SIN_RESPUESTA, horaDeEnvio, venceEnvio, type Canal, type TipoRecordatorio } from "./reglas";
