---
title: Módulos del monolito
status: en-curso
scope: src/modules/
last_updated: 2026-12-28
verified_commit: n/a
---

# Módulos del monolito

El sistema es un monolito modular ([[0001-monolito-modular]]): un solo código base con módulos de fronteras claras. Cada módulo es dueño de sus tablas y solo se usa a través de su `index.ts`.

---

## Responsabilidades

| Módulo | Qué hace | Tablas propias | Estado |
|---|---|---|---|
| `conversation` | Recibe el webhook de WhatsApp, lleva la máquina de estados del chat, envía mensajes, crea casos pendientes y alimenta la bandeja de respuestas de la secretaria ([[0011-numero-whatsapp-coexistencia]]) | `conversations`, `messages`, `handoff_requests` | en-curso: máquina de estados del bot (`bot/maquina.ts`), proceso del webhook (`procesar.ts`), bandeja (`bandeja.ts`), casos ([[whatsapp-integration]]) |
| `agenda` | Reglas de disponibilidad, cálculo de huecos, reservar, reprogramar, cancelar | `appointment_types`, `availability_rules`, `availability_exceptions`, `appointments` | en-curso: horas libres (`disponibilidad.ts`), reglas de 14 días y 24 horas (`reglas.ts`), reserva del bot, cancelación y cambios desde Calendar (`reservas.ts`) |
| `patients` | Pacientes, consentimiento, cifrado y búsqueda por DUI | `patients` | en-curso: búsqueda, ficha, DUI revelado con auditoría, alta desde el bot con DUI cifrado (`registro.ts`) |
| `reminders` | Programa y envía recordatorios por WhatsApp y correo, con idempotencia | `reminders` | en-curso: horas (`reglas.ts`), pasada del cron y alerta sin respuesta (`ejecutar.ts`) ([[reminders]]) |
| `sync` | Sincronización en dos vías con Google Calendar | `calendar_sync_state` | en-curso: lectura de títulos, cambios normalizados, estado y canal de avisos ([[google-calendar-sync]]) |
| (transversal) | Personal del panel y auditoría | `staff_users`, `audit_log` | planificado |

## Fronteras

- Un módulo no importa archivos internos de otro; solo su `index.ts`.
- Solo `agenda` escribe en `appointments`. `conversation` y el panel piden cambios a `agenda`.
- Solo `patients` lee o escribe el DUI. Ver [[security-and-privacy]].
- Solo `sync` habla con Google Calendar. Solo `conversation` y `reminders` hablan con WhatsApp, a través de `src/lib/whatsapp/`.

## Dependencias permitidas

```
conversation ──► agenda ──► sync
      │             │
      └──► patients └──► patients
reminders ──► agenda
reminders ──► conversation (historial de plantillas y casos)
```

## Notas

- `sync` no importa `agenda` (evita el ciclo): entrega cambios normalizados y `agenda` los escribe. El estado de la sincronización y el canal de avisos son de `sync`.
- Cuando un módulo se implemente, cada uno recibe su propio documento con el esquema de [[CONVENTIONS]] y esta tabla se actualiza.

## Conexiones

- [[INDEX]]
- [[supabase-schema]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[reminders]]
- [[security-and-privacy]]
- [[0001-monolito-modular]]
