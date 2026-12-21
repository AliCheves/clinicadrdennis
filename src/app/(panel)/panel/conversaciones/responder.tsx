"use client";

import { useActionState } from "react";
import { panel } from "@/config/content/panel";
import { responderConversacion, type EstadoRespuesta } from "../actions";

const inicial: EstadoRespuesta = { error: null, enviado: 0 };

// Respuesta de la secretaria o el doctor desde el panel. Se envía por el número del consultorio.
export function Responder({ conversacionId }: { conversacionId: string }) {
  const [estado, accion, pendiente] = useActionState(responderConversacion, inicial);
  const t = panel.conversaciones;

  return (
    <form action={accion} className="space-y-2 border-t border-borde px-4 py-3" key={estado.enviado}>
      <input type="hidden" name="conversacionId" value={conversacionId} />
      <label htmlFor="texto-respuesta" className="block text-sm font-bold">
        {t.responder}
      </label>
      <textarea
        id="texto-respuesta"
        name="texto"
        rows={3}
        required
        maxLength={4096}
        placeholder={t.escribir}
        className="block w-full rounded-lg border border-borde bg-fondo px-3 py-2"
      />
      {estado.error && (
        <p role="alert" className="text-sm text-peligro-texto">
          {estado.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pendiente}
        className="inline-flex min-h-11 items-center rounded-lg bg-acento px-4 font-bold text-acento-texto hover:opacity-90 disabled:opacity-70"
      >
        {pendiente ? t.enviando : t.enviar}
      </button>
    </form>
  );
}
