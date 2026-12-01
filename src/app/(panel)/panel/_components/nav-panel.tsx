"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { IconoNav } from "@/config/content/panel";
import { Icono } from "./iconos";

type Enlace = { href: string; etiqueta: string; icono: IconoNav };

// Una sola navegación: fila desplazable en móvil, columna en la barra lateral desde lg.
export function NavPanel({ enlaces, etiqueta }: { enlaces: Enlace[]; etiqueta: string }) {
  const ruta = usePathname();
  return (
    <nav aria-label={etiqueta} className="-mx-1 overflow-x-auto lg:mx-0 lg:overflow-visible">
      <ul className="flex gap-1 px-1 lg:flex-col lg:px-0">
        {enlaces.map((e) => {
          const activa = ruta === e.href || ruta.startsWith(`${e.href}/`);
          return (
            <li key={e.href} className="shrink-0">
              <Link
                href={e.href}
                aria-current={activa ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold whitespace-nowrap transition-colors ${
                  activa
                    ? "bg-acento text-acento-texto shadow-sm"
                    : "text-texto-suave hover:bg-fondo hover:text-texto"
                }`}
              >
                <Icono nombre={e.icono} />
                {e.etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
