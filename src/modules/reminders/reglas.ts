// Cuándo sale cada recordatorio. Horas provisionales hasta que el doctor las confirme
// (respuestas-doctor-cuestionario § Puntos abiertos, 7): se cambian solo aquí.
import { instanteLocal } from "@/modules/agenda";
import type { Database } from "@/types/database";

export type TipoRecordatorio = Database["public"]["Enums"]["reminder_kind"];
export type Canal = Database["public"]["Enums"]["reminder_channel"];

export const HORA_DOS_DIAS = "10:00";
export const HORA_MISMO_DIA = "09:00";
// Citas de la mañana (sábado desde las 8:00): el aviso sale la tarde anterior, no de madrugada.
export const HORA_VISPERA = "18:00";
const ANTICIPACION_MISMO_DIA_MS = 2 * 3_600_000;
// Sin respuesta al recordatorio de dos días en este plazo: caso para la secretaria.
export const HORAS_SIN_RESPUESTA = 24;

const DIA = 86_400_000; // El Salvador no tiene horario de verano (ADR-0007)

export function horaDeEnvio(tipo: TipoRecordatorio, cita: Date): Date {
  if (tipo === "dos_dias") return instanteLocal(new Date(cita.getTime() - 2 * DIA), HORA_DOS_DIAS);
  const manana = instanteLocal(cita, HORA_MISMO_DIA);
  if (cita.getTime() - manana.getTime() >= ANTICIPACION_MISMO_DIA_MS) return manana;
  return instanteLocal(new Date(cita.getTime() - DIA), HORA_VISPERA);
}

// Después de este momento ya no tiene sentido enviarlo (por ejemplo, tras una caída del cron).
export function venceEnvio(tipo: TipoRecordatorio, cita: Date): Date {
  if (tipo === "dos_dias") return new Date(horaDeEnvio(tipo, cita).getTime() + DIA);
  return new Date(cita.getTime() - 30 * 60_000);
}
