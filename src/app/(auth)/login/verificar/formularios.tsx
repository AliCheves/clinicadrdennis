"use client";

import Image from "next/image";
import { useActionState } from "react";
import { panel } from "@/config/content/panel";
import { empezarInscripcion, verificarCodigo, type EstadoCodigo, type EstadoInscripcion } from "./actions";

const t = panel.dosPasos;
const boton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-md bg-acento px-6 font-bold text-acento-texto transition-colors hover:bg-acento-hover disabled:opacity-70";

function Aviso({ texto }: { texto: string }) {
  return (
    <p role="alert" className="rounded-md bg-peligro-fondo px-4 py-3 text-peligro-texto">
      {texto}
    </p>
  );
}

export function CodigoForm() {
  const [estado, accion, pendiente] = useActionState<EstadoCodigo, FormData>(verificarCodigo, { error: null });
  return (
    <form action={accion} className="space-y-5" noValidate>
      <div className="space-y-2">
        <label htmlFor="codigo" className="block font-bold">
          {t.codigo}
        </label>
        <input
          id="codigo"
          name="codigo"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          required
          className="block min-h-12 w-full rounded-md border border-borde bg-superficie px-4 text-lg tracking-widest"
        />
      </div>
      {estado.error && <Aviso texto={estado.error} />}
      <button type="submit" disabled={pendiente} className={boton}>
        {pendiente ? t.verificando : t.verificar}
      </button>
    </form>
  );
}

export function InscripcionForm() {
  const [estado, accion, pendiente] = useActionState<EstadoInscripcion>(empezarInscripcion, { error: null, qr: null, clave: null });
  if (estado.qr && estado.clave) {
    return (
      <div className="space-y-5">
        <p>{t.escanear}</p>
        <Image src={estado.qr} alt={t.qr} width={200} height={200} unoptimized className="mx-auto rounded-md bg-white p-2" />
        <p className="text-sm text-texto-suave">
          {t.clave} <code className="font-bold break-all text-texto">{estado.clave}</code>
        </p>
        <CodigoForm />
      </div>
    );
  }
  return (
    <form action={accion} className="space-y-5">
      {estado.error && <Aviso texto={estado.error} />}
      <button type="submit" disabled={pendiente} className={boton}>
        {t.empezar}
      </button>
    </form>
  );
}
