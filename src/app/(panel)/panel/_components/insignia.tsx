import { estadoCaso, estadoCita } from "@/config/content/panel";
import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
type Tono = "ok" | "info" | "alerta" | "peligro" | "neutro";

const clases: Record<Tono, string> = {
  ok: "bg-ok-fondo text-ok-texto",
  info: "bg-info-fondo text-info-texto",
  alerta: "bg-alerta-fondo text-alerta-texto",
  peligro: "bg-peligro-fondo text-peligro-texto",
  neutro: "bg-neutro-fondo text-neutro-texto",
};

// Franja lateral de cada cita, del mismo tono que su insignia (clases literales para Tailwind).
const barras: Record<Tono, string> = {
  ok: "border-l-ok-texto",
  info: "border-l-info-texto",
  alerta: "border-l-alerta-texto",
  peligro: "border-l-peligro-texto",
  neutro: "border-l-neutro-texto/40",
};

const puntos: Record<Tono, string> = {
  ok: "bg-ok-texto",
  info: "bg-info-texto",
  alerta: "bg-alerta-texto",
  peligro: "bg-peligro-texto",
  neutro: "bg-neutro-texto",
};

const tonoCita: Record<Enums["appointment_status"], Tono> = {
  programada: "info",
  confirmada: "ok",
  completada: "neutro",
  no_asistio: "alerta",
  cancelada: "peligro",
};

const tonoCaso: Record<Enums["handoff_status"], Tono> = {
  abierto: "alerta",
  en_curso: "info",
  resuelto: "ok",
};

export function Insignia({ tono, children }: { tono: Tono; children: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${clases[tono]}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${puntos[tono]}`} />
      {children}
    </span>
  );
}

export function InsigniaCita({ estado }: { estado: Enums["appointment_status"] }) {
  return <Insignia tono={tonoCita[estado]}>{estadoCita[estado]}</Insignia>;
}

export function InsigniaCaso({ estado }: { estado: Enums["handoff_status"] }) {
  return <Insignia tono={tonoCaso[estado]}>{estadoCaso[estado]}</Insignia>;
}

export function barraCita(estado: Enums["appointment_status"]): string {
  return `border-l-4 ${barras[tonoCita[estado]]}`;
}

export function puntoCita(estado: Enums["appointment_status"]): string {
  return puntos[tonoCita[estado]];
}
