---
title: Fase 1 — Agendar por WhatsApp con Google Calendar
status: en-curso
scope: src/app/api/, src/lib/whatsapp/, src/lib/google/, src/modules/conversation/, src/modules/agenda/, src/modules/sync/, src/modules/patients/, supabase/migrations/
last_updated: 2026-12-21
---

# Fase 1 — Agendar por WhatsApp con Google Calendar

El paciente agenda, consulta, reprograma y cancela su cita por WhatsApp. Google Calendar sigue siendo la agenda única ([[0003-calendar-fuente-de-verdad]]): el bot crea los eventos y lo que la secretaria agenda a mano llega a la base de datos. La secretaria responde los casos desde la bandeja del panel ([[0011-numero-whatsapp-coexistencia]], [[0015-coexistencia-bot-y-celular]]).

## Alcance

1. Webhook de WhatsApp (`/api/whatsapp/webhook`): verificación, firma `X-Hub-Signature-256`, idempotencia por `wa_message_id`, respuesta 200 inmediata.
2. Cliente delgado de la Cloud API en `src/lib/whatsapp/`: texto, botones, listas y plantillas.
3. Máquina de estados del bot en `conversation`, pura y probada sin red: menú, consentimiento, registro de paciente nuevo, agendar, consultar, reprogramar, cancelar y hablar con la clínica.
4. Disponibilidad y reserva en `agenda`: horario, excepciones, citas y ocupación de Calendar; reserva sin doble cita del bot; regla de 14 días y de 24 horas.
5. Cliente delgado de Google Calendar en `src/lib/google/` y módulo `sync`: crear, mover y cancelar eventos; sincronización incremental con `syncToken`; lectura del formato `Nombre · Teléfono · Tipo`; avisos push con respaldo por cron.
6. Endpoints de cron protegidos con `CRON_SECRET` ([[0002-runtime-del-backend]]).
7. Bandeja de la secretaria en `/panel/conversaciones`: responder dentro de la ventana de 24 horas y devolver la conversación al bot.
8. Barreras antes del piloto: interruptor del bot y lista de teléfonos de prueba.

## Fuera de alcance

- Recordatorios y correo (Fase 2, [[reminders]]).
- Registrar el número real del consultorio en la API, Embedded Signup y coexistencia (necesitan la cuenta del doctor y la aprobación de Meta).
- Crear cuentas, proyectos de Supabase en la nube o planes de pago.
- Autenticación en dos pasos (antes de la Fase 3).

## Definición de hecho

- Lint, tipos, build y pruebas en verde, o el motivo escrito de lo que no corrió.
- Las pruebas del bot, la disponibilidad, la lectura de títulos, la firma del webhook y el cliente de Calendar corren sin red.
- Nada se envía a Meta ni a Google en las pruebas.
- Docs de WhatsApp, Calendar, módulos, esquema y panel actualizados; entrada en [[CHANGELOG]].

## Estado (2026-12-21)

Auditoría en [[fase-1-auditoria]]. Alí delegó la aprobación el 2026-12-21. Implementada en `feature/fase-1-agendar`:

- Lint, tipos y build ✓ (con y sin variables). Vitest 73/73. pgTAP 37/37. Integración contra Supabase local 6/6 (`npm run test:integracion`).
- Playwright no corrió en esta sesión (sin navegador disponible); corre en CI.
- Falta conectar las cuentas del doctor: [[runbook-activar-bot]].
- Pendiente para la Fase 2: plantillas, recordatorios, correo y aviso a la secretaria por WhatsApp.

## Conexiones

- [[fase-1-auditoria]]
- [[README-planes]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[modules-overview]]
- [[0016-franja-nominal-de-30-minutos]]
- [[runbook-activar-bot]]
