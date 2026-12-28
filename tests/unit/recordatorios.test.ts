import { describe, expect, it, vi } from "vitest";
import { correoRecordatorio, plantillaDosDias } from "@/config/content/recordatorios";
import { CorreoError, enviarCorreo } from "@/lib/email";
import { aCuerpoMeta } from "@/lib/whatsapp";
import { horaDeEnvio, venceEnvio } from "@/modules/reminders";

const local = (f: Date) => new Date(f.getTime() - 6 * 3_600_000).toISOString().slice(0, 16);

describe("hora de los recordatorios", () => {
  const lunesTarde = new Date("2027-01-04T19:00:00Z"); // 1:00 p. m.
  const sabado8 = new Date("2027-01-09T14:00:00Z"); // 8:00 a. m.

  it("dos días antes a las 10:00, hora de El Salvador", () => {
    expect(local(horaDeEnvio("dos_dias", lunesTarde))).toBe("2027-01-02T10:00");
    expect(local(horaDeEnvio("dos_dias", sabado8))).toBe("2027-01-07T10:00");
  });

  it("el mismo día a las 9:00; las citas de la mañana, la tarde anterior", () => {
    expect(local(horaDeEnvio("mismo_dia", lunesTarde))).toBe("2027-01-04T09:00");
    expect(local(horaDeEnvio("mismo_dia", sabado8))).toBe("2027-01-08T18:00");
    expect(local(horaDeEnvio("mismo_dia", new Date("2027-01-09T17:00:00Z")))).toBe("2027-01-09T09:00"); // 11:00
  });

  it("siempre vence después de la hora de envío y antes de la cita", () => {
    for (const cita of [lunesTarde, sabado8]) {
      for (const tipo of ["dos_dias", "mismo_dia"] as const) {
        expect(venceEnvio(tipo, cita).getTime()).toBeGreaterThan(horaDeEnvio(tipo, cita).getTime());
        expect(venceEnvio(tipo, cita).getTime()).toBeLessThan(cita.getTime());
      }
    }
  });
});

describe("mensajes", () => {
  it("arma la plantilla con parámetros limpios y un payload por botón", () => {
    const cuerpo = aCuerpoMeta("+50370000001", plantillaDosDias("c1", "Paciente\n de  Prueba", "lunes")) as {
      type: string;
      template: { name: string; language: unknown; components: unknown[] };
    };
    expect(cuerpo.type).toBe("template");
    expect(cuerpo.template).toMatchObject({ name: "recordatorio_2_dias", language: { code: "es" } });
    expect(cuerpo.template.components[0]).toEqual({
      type: "body",
      parameters: [{ type: "text", text: "Paciente de Prueba" }, { type: "text", text: "lunes" }],
    });
    expect(cuerpo.template.components.slice(1)).toEqual(
      ["confirmar", "reprogramar", "cancelar"].map((a, i) => ({
        type: "button",
        sub_type: "quick_reply",
        index: String(i),
        parameters: [{ type: "payload", payload: `rec:${a}:c1` }],
      })),
    );
  });

  it("escapa el nombre en el correo", () => {
    expect(correoRecordatorio("<b>Paciente</b>", "lunes").html).toContain("&lt;b&gt;Paciente");
  });

  it("envía por Resend con clave de idempotencia y no repite datos en el error", async () => {
    const correo = { para: "paciente@ejemplo.test", asunto: "a", texto: "t", html: "h", claveIdempotencia: "k1" };
    const ok = vi.fn(async () => Response.json({ id: "e1" }));
    const config = { apiKey: "x", remitente: "Citas <citas@ejemplo.test>" };
    expect(await enviarCorreo(config, correo, ok as unknown as typeof fetch)).toBe("e1");
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({ "Idempotency-Key": "k1" });
    const mal = vi.fn(async () => new Response("paciente@ejemplo.test", { status: 422 }));
    const error = await enviarCorreo(config, correo, mal as unknown as typeof fetch).catch((e) => e);
    expect(error).toBeInstanceOf(CorreoError);
    expect(error.message).not.toContain("paciente@");
  });
});
