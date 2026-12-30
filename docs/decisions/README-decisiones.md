---
title: Registro de decisiones (ADR)
status: en-curso
scope: docs/decisions/
last_updated: 2026-12-30
---

# Registro de decisiones (ADR)

Una decisión por archivo. Un ADR aceptado no se edita para cambiar de opinión: se crea uno nuevo que lo reemplaza y el viejo pasa a `Reemplazado`. Los estados son `Propuesto`, `Aceptado`, `Reemplazado` y `Rechazado`.

## Plantilla

```
---
title: ADR-NNNN — Título
status: propuesto | aceptado | reemplazado | rechazado
fecha: AAAA-MM-DD
last_updated: AAAA-MM-DD
---
# ADR-NNNN — Título
**Estado:** ...
## Contexto
## Decisión
## Consecuencias
## Alternativas
## Conexiones
```

## Decisiones

| ADR | Decisión | Estado |
|---|---|---|
| [[0001-monolito-modular]] | Monolito modular, no microservicios | Aceptado |
| [[0002-runtime-del-backend]] | Runtime del backend: Next.js único con cron de Supabase (opción B) | Aceptado |
| [[0003-calendar-fuente-de-verdad]] | Google Calendar es la verdad sobre la ocupación | Aceptado |
| [[0004-bot-determinista-sin-ia]] | Bot determinista con botones y listas, sin IA en el MVP | Aceptado |
| [[0005-whatsapp-cloud-api-directo]] | WhatsApp Cloud API de Meta directo, con cuentas a nombre del doctor | Aceptado |
| [[0006-typescript-y-postgresql]] | TypeScript en todo el proyecto y PostgreSQL | Aceptado |
| [[0007-zona-horaria-y-fechas]] | Zona horaria America/El_Salvador, fechas en UTC | Aceptado |
| [[0008-un-doctor-un-consultorio]] | Un solo doctor y un solo consultorio | Aceptado |
| [[0009-datos-sensibles]] | DUI cifrado y nada clínico en el chat | Aceptado |
| [[0010-acceso-a-datos-solo-por-servidor]] | Todo acceso a datos de pacientes pasa por la capa de servidor | Aceptado |
| [[0011-numero-whatsapp-coexistencia]] | Número del consultorio solo en la Cloud API, con bandeja de respuestas en el panel (opción C) | Aceptado, reemplazado en parte por ADR-0015 |
| [[0012-recordatorios-idempotentes]] | Recordatorios idempotentes | Aceptado |
| [[0013-documentacion-como-vault]] | Documentación como vault de Obsidian, en español | Aceptado |
| [[0014-panel-base-antes-del-bot]] | Construir el panel base antes que el bot | Aceptado |
| [[0015-coexistencia-bot-y-celular]] | Bot y celular en el mismo número (coexistencia) | Aceptado |
| [[0016-franja-nominal-de-30-minutos]] | La franja de 30 minutos es nominal; la secretaria puede sobreagendar | Aceptado |
| [[0017-horas-de-recordatorios]] | Horas de los recordatorios y alerta sin respuesta | Aceptado (provisional) |
| [[0018-turno-entre-bot-y-celular]] | Turno entre el bot y el celular: pausa de 24 horas | Aceptado (provisional) |

Las decisiones 0001 a 0012 salen de la propuesta de proyecto del 2026-10-10; se registraron como ADR el 2026-10-20.

## Decisiones abiertas


## Conexiones

- [[INDEX]]
- [[CONVENTIONS]]
