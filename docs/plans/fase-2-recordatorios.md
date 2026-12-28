---
title: Fase 2 — Recordatorios
status: en-curso
scope: src/modules/reminders/, src/lib/email/, src/modules/conversation/casos.ts, src/app/api/cron/recordatorios/, supabase/migrations/
last_updated: 2026-12-28
---

# Fase 2 — Recordatorios

Recordar la cita dos días antes y el mismo día por WhatsApp y correo, recibir la confirmación y avisar a la secretaria cuando el paciente no responde.

## Alcance

1. Programar y enviar recordatorios desde un cron, a lo sumo una vez cada uno ([[0012-recordatorios-idempotentes]]).
2. Plantillas con botones Confirmar, Reprogramar y Cancelar.
3. Correo con Resend cuando el paciente tiene.
4. Caso para la secretaria si no hay respuesta ([[0017-horas-de-recordatorios]]) y aviso a su WhatsApp por cada caso nuevo.
5. Corregir la sincronización: vincular la cita al corregir el título y volver a pedir confirmación si la cita cambia de hora.

## Fuera de alcance

- Enviar las plantillas a Meta, crear cuentas o activar el envío: lo aprueba Alí en ese momento.
- Autenticación en dos pasos, coexistencia e importación del Excel.

## Estado (2026-12-28)

Implementada. Lint, tipos y build ✓. Vitest 83/83, pgTAP 40/40 e integración 14/14 contra Supabase local. Nada se conectó a Meta, Google ni Resend. Falta activar: [[runbook-activar-bot]].

## Conexiones

- [[fase-2-auditoria]]
- [[reminders]]
- [[README-planes]]
