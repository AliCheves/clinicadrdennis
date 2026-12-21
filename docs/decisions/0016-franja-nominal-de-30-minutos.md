---
title: ADR-0016 — La franja de 30 minutos es nominal, no un límite rígido
status: aceptado
fecha: 2026-12-21
last_updated: 2026-12-21
---

# ADR-0016 — La franja de 30 minutos es nominal, no un límite rígido

**Estado:** Aceptado el 2026-12-21 por Alí. Cierra la pregunta de capacidad abierta en [[fase-0-5-auditoria]] (D6) y en [[respuestas-doctor-cuestionario]] (punto abierto 1).

## Contexto

Con citas de 30 minutos, el horario del doctor da 35 franjas por semana y él reporta unos 44 pacientes. En la reunión del 2026-11-26 respondió "algunos sí, alguno no" a si los controles duran menos. El 2026-12-21 Alí lo explicó así: unas consultas duran más y otras menos, y ningún doctor trabaja con un horario perfecto. No es un error de los datos.

## Decisión

1. **La duración de 30 minutos es nominal.** Sirve para ofrecer horas al paciente, no para medir la consulta real.
2. **El bot ofrece solo franjas libres en Google Calendar**, con `slot_capacity = 1`. Así el bot nunca agenda dos pacientes en la misma hora por su cuenta.
3. **La secretaria puede sobreagendar a mano en Calendar.** Dos eventos en la misma hora, eventos más cortos o más largos y citas fuera del horario son válidos. `sync` los refleja tal cual, sin rechazarlos, sin moverlos y sin marcarlos como error.
4. **El panel muestra los traslapes** como algo normal, sin alertas.
5. **No se cambia el esquema.** `slot_capacity` y `slot_step_min` siguen en `availability_rules`. Si el doctor quiere que el bot ofrezca dos pacientes por franja en ciertos horarios, se cambia con una migración nueva, sin tocar código.

## Consecuencias

- La pregunta de capacidad deja de bloquear la Fase 1.
- Los recordatorios usan la hora del evento en Calendar, no la franja nominal.
- Cuando la agenda real se llena por sobreagenda manual, el bot puede quedarse sin horas que ofrecer antes que la secretaria. En ese caso ofrece hablar con la clínica (caso pendiente).

## Alternativas

- **Subir `slot_capacity` a 2 en todos los horarios.** Llena la agenda de más y el doctor no lo pidió.
- **Franjas de 20 o 25 minutos.** Contradice las respuestas del cuestionario (ambos tipos de cita duran 30 minutos).
- **Rechazar en `sync` los eventos que se traslapan.** Rompe la agenda mixta: la secretaria agenda a mano en Calendar ([[0003-calendar-fuente-de-verdad]]).

## Conexiones

- [[0003-calendar-fuente-de-verdad]]
- [[google-calendar-sync]]
- [[respuestas-doctor-cuestionario]]
- [[fase-0-5-auditoria]]
- [[README-decisiones]]
