import type { Metadata } from "next";
import Link from "next/link";
import { panel } from "@/config/content/panel";
import { requireStaff } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase";
import { etiquetaFechaHora } from "@/modules/agenda";
import { listarConversaciones, mensajesDe, ventanaAbierta } from "@/modules/conversation";
import { formatearTelefono } from "@/modules/patients";
import { Encabezado } from "../_components/encabezado";
import { Insignia } from "../_components/insignia";
import { devolverConversacion } from "../actions";
import { Responder } from "./responder";

export const metadata: Metadata = { title: panel.conversaciones.titulo };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bandeja de WhatsApp (ADR-0011 opción C, fase-1-auditoria §6): leer, responder dentro de la ventana
// de 24 horas y devolver la conversación al asistente.
export default async function ConversacionesPage({ searchParams }: PageProps<"/panel/conversaciones">) {
  await requireStaff(["doctor", "secretaria"]);
  const { c } = await searchParams;
  const seleccion = typeof c === "string" && UUID.test(c) ? c : null;
  const supabase = await createServerSupabase();
  const [conversaciones, mensajes] = await Promise.all([
    listarConversaciones(supabase),
    seleccion ? mensajesDe(supabase, seleccion) : Promise.resolve([]),
  ]);
  const actual = conversaciones.find((x) => x.id === seleccion);
  const t = panel.conversaciones;

  return (
    <>
      <Encabezado titulo={t.titulo} descripcion={t.descripcion} />
      {conversaciones.length === 0 ? (
        <p className="text-texto-suave">{t.vacio}</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <ul className="divide-y divide-borde self-start rounded-xl border border-borde bg-superficie shadow-sm">
            {conversaciones.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/panel/conversaciones?c=${x.id}`}
                  aria-current={x.id === seleccion ? "true" : undefined}
                  className={`block space-y-1 border-l-4 py-3 pr-4 pl-3 hover:bg-fondo ${x.id === seleccion ? "border-l-acento bg-fondo" : "border-l-transparent"}`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="leading-snug font-semibold">{x.paciente ?? formatearTelefono(x.telefono)}</span>
                    {x.necesitaPersona && <Insignia tono="alerta">{t.necesitaPersona}</Insignia>}
                  </span>
                  {x.ultimoMensaje && <span className="block truncate text-sm text-texto-suave">{x.ultimoMensaje}</span>}
                  <span className="block text-xs text-texto-suave">{etiquetaFechaHora(x.actualizada)}</span>
                </Link>
              </li>
            ))}
          </ul>

          <section aria-label={t.titulo} className="min-w-0 rounded-xl border border-borde bg-superficie shadow-sm">
            {!actual ? (
              <p className="px-4 py-6 text-texto-suave">{t.elegir}</p>
            ) : (
              <>
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-borde px-4 py-3">
                  <div>
                    <h2 className="font-titulo text-lg font-semibold">{actual.paciente ?? t.sinPaciente}</h2>
                    <p className="text-sm tabular-nums text-texto-suave">{formatearTelefono(actual.telefono)}</p>
                  </div>
                  {actual.necesitaPersona && (
                    <form action={devolverConversacion}>
                      <input type="hidden" name="conversacionId" value={actual.id} />
                      <button
                        type="submit"
                        title={t.devolverAyuda}
                        className="inline-flex min-h-11 items-center rounded-lg border border-borde bg-superficie px-3 text-sm font-bold hover:border-acento hover:text-acento"
                      >
                        {t.devolver}
                      </button>
                    </form>
                  )}
                </header>
                <ol className="space-y-3 px-4 py-4">
                  {mensajes.map((m) => (
                    <li key={m.id} className={`flex ${m.direccion === "out" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2 shadow-sm ${
                          m.direccion === "out" ? "rounded-br-sm bg-info-fondo text-info-texto" : "rounded-bl-sm border border-borde bg-fondo"
                        }`}
                      >
                        <p className="text-xs font-bold">
                          {m.direccion === "in" ? t.paciente : (m.enviadoPor ?? (m.desdeCelular ? t.celular : t.bot))}
                        </p>
                        {m.texto !== null ? (
                          <p className="break-words whitespace-pre-line">{m.texto}</p>
                        ) : (
                          <p className="text-sm italic opacity-80">{m.desdeCelular ? t.celularOmitido : t.mensajeOmitido}</p>
                        )}
                        <p className="mt-1 text-right text-xs opacity-80">{etiquetaFechaHora(m.fecha)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                {ventanaAbierta(actual.ultimoEntrante) ? (
                  <Responder conversacionId={actual.id} />
                ) : (
                  <p className="border-t border-borde px-4 py-3 text-sm text-texto-suave">{t.ventanaCerrada}</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
