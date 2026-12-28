---
title: ADR-0017 — Horas de los recordatorios y alerta sin respuesta
status: aceptado
fecha: 2026-12-28
last_updated: 2026-12-28
---

# ADR-0017 — Horas de los recordatorios y alerta sin respuesta

**Estado:** Aceptado de forma provisional el 2026-12-28, por la delegación de Alí ("i dont care what we need to do, just do it"). El doctor todavía no indicó las horas.

## Contexto

El doctor pidió recordar la cita dos días antes y el mismo día, y una alerta cuando el paciente no responde ([[respuestas-doctor-cuestionario]]). No dio la hora. Los sábados atiende desde las 8:00.

## Decisión

- Dos días antes: 10:00.
- El mismo día: 9:00, si faltan al menos 2 horas para la cita.
- Citas de la mañana en que eso no alcanza (sábado antes de las 11:00): 18:00 del día anterior.
- Sin respuesta 24 horas después del recordatorio de dos días, o si WhatsApp rechazó el envío: caso para la secretaria, para que llame.

## Consecuencias

- Las horas viven solo en `src/modules/reminders/reglas.ts`; cambiarlas no toca la base de datos.
- Las citas de sábado temprano reciben el segundo recordatorio la víspera, no el mismo día. Hay que confirmarlo con el doctor.
- El correo no lleva botones: la confirmación es por WhatsApp.

## Alternativas

- Recordatorio del sábado a las 6:00 o 7:00: muy temprano.
- Esperar la respuesta del doctor: detiene la fase por un dato fácil de cambiar.

## Conexiones

- [[reminders]]
- [[0012-recordatorios-idempotentes]]
- [[README-decisiones]]
