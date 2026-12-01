import type { ReactNode } from "react";
import { navegacion, panel, rolEtiqueta } from "@/config/content/panel";
import { requireStaff } from "@/lib/auth";
import { getSupabaseConfig, isLocalSupabaseUrl } from "@/lib/supabase";
import { cerrarSesion } from "../actions";
import { Icono } from "./iconos";
import { NavPanel } from "./nav-panel";

function iniciales(nombre: string): string {
  return nombre
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function BotonSalir({ compacto = false }: { compacto?: boolean }) {
  return (
    <form action={cerrarSesion}>
      <button
        type="submit"
        aria-label={compacto ? panel.cerrarSesion : undefined}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-borde px-3 text-sm font-bold text-texto-suave hover:bg-fondo hover:text-texto"
      >
        <Icono nombre="salir" className="size-4" />
        {!compacto && panel.cerrarSesion}
      </button>
    </form>
  );
}

export async function PanelShell({ children }: { children: ReactNode }) {
  const staff = await requireStaff();
  const enlaces = navegacion
    .filter((n) => n.roles.includes(staff.role))
    .map(({ href, etiqueta, icono }) => ({ href, etiqueta, icono }));
  const config = getSupabaseConfig();
  const demo = config ? isLocalSupabaseUrl(config.url) : false;

  return (
    <div className="zona-panel min-h-dvh bg-fondo lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20 focus:rounded focus:bg-superficie focus:px-4 focus:py-3"
      >
        Saltar al contenido
      </a>

      <aside className="border-b border-borde bg-superficie lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 lg:px-5 lg:pt-6 lg:pb-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-acento text-acento-texto">
              <Icono nombre="marca" className="size-5" />
            </span>
            <p className="font-titulo text-base leading-tight font-semibold tracking-tight lg:text-lg">{panel.titulo}</p>
          </div>
          <div className="lg:hidden">
            <BotonSalir compacto />
          </div>
        </div>

        <div className="px-3 pb-3 lg:flex-1 lg:px-3">
          <NavPanel enlaces={enlaces} etiqueta={panel.navegacion} />
        </div>

        <div className="hidden border-t border-borde p-4 lg:block">
          <div className="mb-3 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-neutro-fondo text-sm font-bold text-neutro-texto"
            >
              {iniciales(staff.fullName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{staff.fullName}</p>
              <p className="text-xs text-texto-suave">{rolEtiqueta[staff.role]}</p>
            </div>
          </div>
          <BotonSalir />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {demo && (
          <p className="border-b border-aviso-borde/30 bg-aviso-fondo px-5 py-2 text-center text-sm font-bold text-aviso-texto">
            {panel.avisoDemo}
          </p>
        )}
        <p className="px-5 pt-4 text-sm text-texto-suave lg:hidden">
          {staff.fullName} · {rolEtiqueta[staff.role]}
        </p>
        <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-5 py-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
