import type { Metadata } from "next";
import Link from "next/link";
import { estadoCita, panel } from "@/config/content/panel";
import { requireStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase";
import {
  agruparPorDia,
  citasDeSemana,
  diaDeSemana,
  esHoy,
  etiquetaDia,
  hora,
  reglasDeHorario,
  semanaDesdeParametro,
} from "@/modules/agenda";
import { Encabezado } from "../_components/encabezado";
import { barraCita, InsigniaCita, puntoCita } from "../_components/insignia";
import { NavegarSemana } from "../_components/navegar-semana";

export const metadata: Metadata = { title: panel.semana.titulo };

export default async function SemanaPage({ searchParams }: PageProps<"/panel/semana">) {
  await requireStaff(["doctor"]);
  const { semana } = await searchParams;
  const lunes = semanaDesdeParametro(typeof semana === "string" ? semana : undefined);
  const supabase = await createServerSupabase();
  const [citas, reglas] = await Promise.all([citasDeSemana(supabase, lunes), reglasDeHorario(supabase)]);
  const dias = agruparPorDia(lunes, citas);
  const diasConConsulta = new Set(reglas.map((r) => r.weekday));
  const activas = citas.filter((c) => c.estado !== "cancelada");
  const porEstado = Object.entries(estadoCita)
    .map(([estado, etiqueta]) => ({
      estado: estado as keyof typeof estadoCita,
      etiqueta,
      n: citas.filter((c) => c.estado === estado).length,
    }))
    .filter((e) => e.n > 0);
  const t = panel.semana;

  return (
    <>
      <Encabezado titulo={t.titulo} descripcion={t.descripcion}>
        <NavegarSemana ruta="/panel/semana" lunes={lunes} />
      </Encabezado>

      <section aria-label={t.total} className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl bg-acento px-5 py-4 text-acento-texto shadow-sm">
          <p className="text-sm font-bold opacity-90">{t.total}</p>
          <p className="font-titulo text-4xl font-semibold tabular-nums">{activas.length}</p>
        </div>
        {porEstado.map((e) => (
          <div key={e.estado} className="rounded-xl border border-borde bg-superficie px-5 py-4 shadow-sm">
            <p className="flex items-center gap-2 text-sm text-texto-suave">
              <span aria-hidden="true" className={`size-2 rounded-full ${puntoCita(e.estado)}`} />
              {e.etiqueta}
            </p>
            <p className="font-titulo text-4xl font-semibold tabular-nums">{e.n}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {dias.map(({ dia, citas: delDia }) => {
          const visibles = delDia.filter((c) => c.estado !== "cancelada");
          return (
            <section
              key={dia.toISOString()}
              aria-label={etiquetaDia(dia)}
              className={`min-w-0 overflow-hidden rounded-xl border bg-superficie shadow-sm ${esHoy(dia) ? "border-acento ring-1 ring-acento" : "border-borde"}`}
            >
              <header
                className={`flex items-center justify-between gap-3 border-b border-borde px-4 py-3 ${esHoy(dia) ? "bg-acento text-acento-texto" : ""}`}
              >
                <h2 className="font-titulo text-lg font-semibold">{etiquetaDia(dia)}</h2>
                <span
                  className={`rounded-full px-2 text-sm font-bold tabular-nums ${esHoy(dia) ? "bg-acento-texto/20" : "bg-neutro-fondo text-neutro-texto"}`}
                >
                  {visibles.length}
                </span>
              </header>
              {!diasConConsulta.has(diaDeSemana(dia)) && delDia.length === 0 ? (
                <p className="px-4 py-4 text-texto-suave">{t.sinConsulta}</p>
              ) : delDia.length === 0 ? (
                <p className="px-4 py-4 text-texto-suave">{t.sinCitas}</p>
              ) : (
                <ul className="divide-y divide-borde">
                  {delDia.map((c) => (
                    <li key={c.id} className={`flex items-start justify-between gap-3 py-3 pr-4 pl-3 ${barraCita(c.estado)}`}>
                      <div className="min-w-0">
                        <p className="text-sm font-bold tabular-nums text-texto-suave">{hora(c.inicio)}</p>
                        {c.pacienteId ? (
                          <Link
                            href={`/panel/pacientes/${c.pacienteId}`}
                            className={`leading-snug font-semibold underline-offset-4 hover:underline ${c.estado === "cancelada" ? "text-texto-suave line-through" : ""}`}
                          >
                            {c.paciente}
                          </Link>
                        ) : (
                          <p className="leading-snug font-semibold text-alerta-texto">{c.tituloCalendar ?? panel.agenda.sinVincular}</p>
                        )}
                        {c.tipo && <p className="text-sm text-texto-suave">{c.tipo}</p>}
                      </div>
                      <InsigniaCita estado={c.estado} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
