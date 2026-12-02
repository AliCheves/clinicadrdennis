---
title: Fase 1 — Agendar por WhatsApp, Calendar y bandeja
status: en-curso
scope: src/app/api/, src/lib/whatsapp/, src/lib/google/, src/modules/conversation, src/modules/agenda, src/modules/patients, src/modules/sync, src/app/(panel)/panel/conversaciones, supabase/migrations/
last_updated: 2026-12-02
---

# Fase 1 — Agendar por WhatsApp, Calendar y bandeja

El bot atiende por WhatsApp: agenda, consulta, reprograma y cancela citas dentro del horario real del doctor, escribe en Google Calendar y lee lo que la secretaria agenda a mano. La secretaria responde desde la bandeja del panel lo que el bot no resuelve. Todo se prueba con el número de pruebas de Meta, un calendario de pruebas y Supabase local. El número real no se toca.

## Requisito previo

La Fase 0.5 fusionada en `main` (PR #6).

## Alcance

1. **Webhook de WhatsApp** con firma verificada, idempotencia y procesamiento después de responder 200.
2. **Bot determinista** ([[0004-bot-determinista-sin-ia]]) con estos flujos:
   - consentimiento;
   - agendar;
   - consultar mi cita;
   - reprogramar y cancelar, con límite de 24 horas;
   - hablar con la clínica.
3. **Pacientes nuevos desde el bot**, con DUI cifrado y consentimiento guardado.
4. **Disponibilidad y reserva** sin doble reserva:
   - horario de `availability_rules`;
   - lo ocupado en Calendar;
   - ventana de 14 días;
   - capacidad por franja.
5. **Sincronización con Google Calendar** en dos vías:
   - el bot crea, mueve y cancela eventos;
   - las citas manuales con el formato fijo se vinculan;
   - las que no lo cumplen quedan "sin vincular".
6. **Bandeja del panel:**
   - la secretaria responde dentro de la ventana de 24 horas y con plantilla fuera de ella;
   - el bot se calla mientras una persona atiende.
7. **Aviso a la secretaria** de cada caso nuevo, por plantilla a su número (pregunta 10 del cuestionario).
8. **Preparación para la coexistencia** ([[0015-coexistencia-bot-y-celular]]):
   - el webhook acepta los ecos de la app (`smb_message_echoes`) y pausa el bot;
   - Embedded Signup queda para cuando Meta apruebe al Tech Provider.
9. **Vincular desde el panel** una cita "sin vincular" a un paciente existente o nuevo.

## Fuera de alcance

- Recordatorios y la alerta de "el paciente no respondió" (Fase 2).
- Embedded Signup y el alta real del número (requieren la aprobación de Meta y de Alí).
- Producción con pacientes reales (Fase 3), TOTP (antes de la Fase 3) e importación del Excel.

## Definición de hecho

- Una conversación completa con el número de pruebas de Meta:
  - agenda una cita que aparece en el calendario de pruebas;
  - la consulta;
  - la reprograma;
  - la cancela.
- Una cita creada a mano en el calendario de pruebas aparece en el panel, vinculada o como "sin vincular".
- Dos reservas simultáneas de la misma franja: solo una gana (prueba automática).
- La secretaria responde desde la bandeja, el paciente de prueba recibe el mensaje y el bot no interrumpe.
- Lint, tipos, build, Vitest, pgTAP y Playwright en verde.
- Docs: [[whatsapp-integration]], [[google-calendar-sync]], [[supabase-schema]], [[panel]] y [[modules-overview]] actualizados, y una entrada en [[CHANGELOG]].

## Conexiones

- [[README-planes]]
- [[02-fase-1-agendar]]
- [[fase-1-auditoria]]
- [[0015-coexistencia-bot-y-celular]]
