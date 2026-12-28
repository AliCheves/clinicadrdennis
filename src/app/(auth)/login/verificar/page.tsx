import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { panel } from "@/config/content/panel";
import { createServerSupabase } from "@/lib/supabase";
import { usarOtraCuenta } from "./actions";
import { CodigoForm, InscripcionForm } from "./formularios";

export const metadata: Metadata = { title: panel.dosPasos.titulo };

async function Verificacion() {
  await connection();
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const inscrito = (auth.user.factors ?? []).some((f) => f.status === "verified");
  return (
    <>
      <p className="text-texto-suave">{inscrito ? panel.dosPasos.descripcion : panel.dosPasos.inscribir}</p>
      {inscrito ? <CodigoForm /> : <InscripcionForm />}
    </>
  );
}

export default function VerificarPage() {
  return (
    <div className="w-full max-w-sm space-y-6 rounded-2xl border border-borde bg-superficie p-8 shadow-sm">
      <h1 className="font-titulo text-3xl font-semibold tracking-tight">{panel.dosPasos.titulo}</h1>
      <Suspense fallback={<p>{panel.cargando}</p>}>
        <Verificacion />
      </Suspense>
      <form action={usarOtraCuenta}>
        <button type="submit" className="min-h-11 text-sm font-bold text-texto-suave underline hover:text-texto">
          {panel.dosPasos.salir}
        </button>
      </form>
    </div>
  );
}
