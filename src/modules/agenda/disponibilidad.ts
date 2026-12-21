// Horas libres para el bot: franjas nominales del horario menos bloqueos, citas y ocupación de
// Calendar. Una franja se ofrece solo si nada se traslapa con ella (ADR-0016: slot_capacity = 1
// para el bot; la secretaria puede sobreagendar a mano). Funciones puras, sin red ni base.

import { addDays } from "date-fns";
import { tz } from "@date-fns/tz";
import { ANTICIPACION_MIN_MINUTOS, DIAS_ADELANTE } from "./reglas";
import { CLINIC_TZ, claveDia, diaDeSemana, instanteLocal } from "./time";

const enClinica = tz(CLINIC_TZ);

export type Intervalo = { inicio: Date; fin: Date };

export type ReglaDisponible = {
  weekday: number;
  start_time: string;
  end_time: string;
  slot_step_min: number;
  slot_capacity: number;
  valid_from: string;
  valid_to: string | null;
};

export type HoraLibre = { inicio: Date; fin: Date };
export type DiaLibre = { dia: Date; clave: string; horas: HoraLibre[] };

export type EntradaDisponibilidad = {
  reglas: ReglaDisponible[];
  ocupado: Intervalo[]; // citas activas, ocupación de Calendar y bloqueos
  extras?: Intervalo[]; // excepciones "extra": horario adicional
  duracionMin: number;
  ahora: Date;
  diasAdelante?: number;
  anticipacionMin?: number;
};

export function seTraslapan(a: Intervalo, b: Intervalo): boolean {
  return a.inicio.getTime() < b.fin.getTime() && b.inicio.getTime() < a.fin.getTime();
}

function vigente(regla: ReglaDisponible, dia: Date): boolean {
  const clave = claveDia(dia);
  return regla.weekday === diaDeSemana(dia) && regla.valid_from <= clave && (!regla.valid_to || regla.valid_to >= clave);
}

// Franjas nominales de un día (inicio cada slot_step_min, de duración `duracionMin`).
export function franjasDelDia(reglas: ReglaDisponible[], dia: Date, duracionMin: number): HoraLibre[] {
  const franjas: HoraLibre[] = [];
  for (const regla of reglas.filter((r) => vigente(r, dia))) {
    const finRegla = instanteLocal(dia, regla.end_time).getTime();
    let t = instanteLocal(dia, regla.start_time).getTime();
    while (t + duracionMin * 60_000 <= finRegla) {
      franjas.push({ inicio: new Date(t), fin: new Date(t + duracionMin * 60_000) });
      t += regla.slot_step_min * 60_000;
    }
  }
  return franjas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

export function diasConHorasLibres(entrada: EntradaDisponibilidad): DiaLibre[] {
  const diasAdelante = entrada.diasAdelante ?? DIAS_ADELANTE;
  const desde = new Date(entrada.ahora.getTime() + (entrada.anticipacionMin ?? ANTICIPACION_MIN_MINUTOS) * 60_000);
  const limite = addDays(entrada.ahora, diasAdelante, { in: enClinica });
  const resultado: DiaLibre[] = [];
  for (let i = 0; i <= diasAdelante; i++) {
    const dia = addDays(entrada.ahora, i, { in: enClinica });
    const franjas = franjasDelDia(entrada.reglas, dia, entrada.duracionMin);
    for (const extra of entrada.extras ?? []) {
      if (claveDia(extra.inicio) !== claveDia(dia)) continue;
      let t = extra.inicio.getTime();
      while (t + entrada.duracionMin * 60_000 <= extra.fin.getTime()) {
        franjas.push({ inicio: new Date(t), fin: new Date(t + entrada.duracionMin * 60_000) });
        t += entrada.duracionMin * 60_000;
      }
    }
    const horas = franjas
      .filter((f) => f.inicio >= desde && f.inicio <= limite)
      .filter((f) => !entrada.ocupado.some((o) => seTraslapan(f, o)))
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
      .filter((f, idx, arr) => idx === 0 || arr[idx - 1].inicio.getTime() !== f.inicio.getTime());
    if (horas.length > 0) resultado.push({ dia, clave: claveDia(dia), horas });
  }
  return resultado;
}

// ¿Sigue libre esta hora? (segunda revisión justo antes de reservar)
export function horaSigueLibre(hora: Intervalo, ocupado: Intervalo[]): boolean {
  return !ocupado.some((o) => seTraslapan(hora, o));
}
