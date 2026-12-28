---
title: Fase 2 — Auditoría (solo lectura)
status: implementado
scope: recordatorios, correo, aviso de casos y vínculos de Calendar
last_updated: 2026-12-28
verified_commit: 03a35c3
---

# Fase 2 — Auditoría (solo lectura)

Auditoría contra `main` @ `03a35c3` (Fase 1 fusionada). Registro histórico: no se vuelve a editar.

**Aprobación.** El 2026-12-28 Alí pidió terminar el proyecto sin detenerse en cada paso ("i dont care what we need to do, just do it"). Se implementa con esa delegación. Cuentas, dinero y mensajes a pacientes reales quedan fuera.

## Lo que había

- Tabla `reminders` con `UNIQUE (appointment_id, channel, kind)`; módulo `reminders` y `src/lib/email` vacíos.
- El webhook ya lee los botones de plantilla, pero el bot no tenía acciones para ellos.

## Hallazgos

1. **Citas que nunca se vinculaban.** Si la secretaria corregía el título de una cita sin vincular, la sincronización guardaba el título pero no el paciente. Sin paciente no hay recordatorio.
2. **Confirmación de otra hora.** Una cita confirmada y luego movida en Calendar seguía como confirmada.
3. **Cita movida y `UNIQUE`.** No se puede crear otra fila para la hora nueva: se reutiliza la misma, con la hora de la cita guardada en `cita_at`.
4. **Bot en pausa.** Con la secretaria en la conversación, la confirmación del paciente se habría perdido.

## Decisiones

1. **D1 — Horas:** [[0017-horas-de-recordatorios]].
2. **D2 — A lo sumo una vez:** se toma un recordatorio a la vez en la base; si el proceso muere a medias queda `fallido` y no se reenvía.
3. **D3 — Barreras:** `RECORDATORIOS_ENABLED`, `BOT_ENABLED` y `WHATSAPP_TEST_NUMBERS` valen para WhatsApp y para correo.
4. **D4 — Sin SDK de Resend:** una llamada con `fetch`, igual que Meta y Google.

## Conexiones

- [[fase-2-recordatorios]]
- [[reminders]]
- [[0012-recordatorios-idempotentes]]
