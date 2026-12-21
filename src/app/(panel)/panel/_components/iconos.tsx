import type { IconoNav } from "@/config/content/panel";

// Trazos de 24×24 al estilo de línea; decorativos (aria-hidden), el texto del enlace es la etiqueta.
const trazos: Record<IconoNav | "marca" | "salir", string> = {
  semana: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h3M8 16h6",
  agenda: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  casos: "M9 11l2 2 4-4M5 4h14v16H5z",
  sinVincular: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16",
  pacientes: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM21 19v-1a4 4 0 0 0-3-3.9M15 4.1a3 3 0 0 1 0 5.8",
  conversaciones: "M21 12a8 8 0 0 1-11.8 7L4 20l1-4.6A8 8 0 1 1 21 12z",
  marca: "M3 12h4l2-5 4 10 2-5h6",
  salir: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
};

export function Icono({ nombre, className = "size-5" }: { nombre: keyof typeof trazos; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={trazos[nombre]} />
    </svg>
  );
}
