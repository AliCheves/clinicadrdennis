// Reglas del consultorio para el bot (respuestas-doctor-cuestionario, ADR-0016).

// Se agenda hasta 2 semanas adelante.
export const DIAS_ADELANTE = 14;
// Anticipación mínima para que el bot ofrezca una hora (fase-1-auditoria, D1).
export const ANTICIPACION_MIN_MINUTOS = 120;
// Cancelar o reprogramar requiere al menos 24 horas de aviso.
export const AVISO_CAMBIO_HORAS = 24;

export function puedeCambiar(inicioCita: Date, ahora: Date = new Date()): boolean {
  return inicioCita.getTime() - ahora.getTime() >= AVISO_CAMBIO_HORAS * 3_600_000;
}
