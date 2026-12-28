---
title: Recordatorios
status: en-curso
scope: src/modules/reminders/, src/lib/email/, src/app/api/cron/recordatorios/
last_updated: 2026-12-28
verified_commit: n/a
---

# Recordatorios

El doctor pidió recordar la cita dos días antes y el mismo día de la consulta, por WhatsApp y por correo electrónico cuando el paciente tiene ([[respuestas-doctor-cuestionario]]). Cada recordatorio se envía una sola vez ([[0012-recordatorios-idempotentes]]).


Implementado en la Fase 2 y probado contra Supabase local; apagado hasta activarlo ([[runbook-activar-bot]]).

---

## Responsabilidades

- Programar los recordatorios de toda cita activa y vinculada a un paciente, venga del bot o de Calendar.
- Enviar los que ya vencieron, por canal, con el texto de la plantilla.
- Cancelar u omitir los de citas canceladas o movidas.

## Fronteras

- No decide si una cita existe ni si está libre; eso es de `agenda`.
- No envía por su cuenta: usa `src/lib/whatsapp/` y `src/lib/email/`.

## Datos

- Tabla `reminders` con `UNIQUE (appointment_id, channel, kind)` ([[supabase-schema]]).
- Variables: `RECORDATORIOS_ENABLED`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`.

## Interfaz

- `GET /api/cron/recordatorios`, con `Authorization: Bearer <CRON_SECRET>`, cada 5 minutos. Llama a `ejecutarRecordatorios()`.
- Botones de las plantillas: `rec:confirmar:<cita>`, `rec:reprogramar:<cita>` y `rec:cancelar:<cita>`. Los atiende la máquina de estados del bot.

## Flujos

Cada pasada del cron:

1. **Programa** los recordatorios de las citas activas de los próximos 4 días (el correo solo si hay `email`). Horas: [[0017-horas-de-recordatorios]].
2. **Reprograma** en la misma fila los de citas que cambiaron de hora (`cita_at` distinto de `starts_at`).
3. **Envía** los vencidos, hasta 25 envíos por pasada; los omitidos no cuentan. `reclamar_recordatorio()` entrega uno a la vez y nunca el mismo a dos ejecuciones.
4. **Revisa sin respuesta:** 24 horas después del recordatorio de dos días, si la cita sigue `programada`, abre un caso con el nombre y la hora. También si WhatsApp rechazó el envío.

Al confirmar, la cita pasa a `confirmada` y se resuelve el caso "sin confirmar" de esa cita. La confirmación se registra aunque la secretaria tenga la conversación.

## Errores y casos borde

- Falla de WhatsApp: ese canal queda `fallido`; el de correo continúa. No hay reintentos.
- Envío interrumpido a medias: `fallido` a los 15 minutos, sin reenviar.
- Cita agendada después de la hora de envío: no se crea ese recordatorio.
- Cita cancelada, fuera de la lista de prueba o con la hora útil vencida: `omitido`, con el motivo en `error`.
- Un correo `fallido` no abre caso.
- Bot apagado: no se envía nada.

## Pruebas

- `tests/unit/recordatorios.test.ts`: horas, forma de la plantilla y correo.
- `tests/integracion/recordatorios.test.ts`: doble ejecución, sin respuesta, confirmación tardía, falla de WhatsApp, cita movida o cancelada, lista de prueba y envío interrumpido.

## Notas

- Todo `scheduled_for` se guarda en UTC y se calcula en hora de El Salvador ([[0007-zona-horaria-y-fechas]]).

## Conexiones

- [[INDEX]]
- [[modules-overview]]
- [[supabase-schema]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[0002-runtime-del-backend]]
- [[0007-zona-horaria-y-fechas]]
- [[0012-recordatorios-idempotentes]]
- [[0017-horas-de-recordatorios]]
- [[fase-2-recordatorios]]
