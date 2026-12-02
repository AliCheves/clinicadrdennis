---
title: Prompt 02 — Fase 1 Agendar
status: en-curso
scope: pegar en Claude Code dentro del repositorio, con la Fase 0.5 fusionada
last_updated: 2026-12-02
---

# Prompt 02 — Fase 1 Agendar

Pega todo lo que sigue, a partir de la línea, en Claude Code. Plan de la fase: [[fase-1-agendar]].

---

Eres el desarrollador de este repositorio. Esta fase conecta el bot de WhatsApp, Google Calendar y la bandeja del panel. Trabajas con compuerta: auditas sin cambiar nada, esperas mi "aprobado" e implementas.

## Lee primero (sin modificar nada)

1. `AGENTS.md`, `CLAUDE.md`, [[INDEX]], [[CONVENTIONS]], [[agents]], [[modules-overview]].
2. [[whatsapp-integration]], [[google-calendar-sync]], [[supabase-schema]], [[security-and-privacy]], [[panel]].
3. Los ADR, en especial 0002, 0003, 0004, 0005, 0009, 0010, 0011 y 0015.
4. [[respuestas-doctor-cuestionario]], incluida la reunión del 2026-11-26.
5. [[fase-1-agendar]] (el contrato) y el código de `main`.

## Parte A — Auditoría (solo lectura)

Entrega `docs/plans/fase-1-auditoria.md` con:

1. Requisitos previos externos (Meta, Google, entorno) y quién hace cada uno.
2. Arquitectura del webhook: firma, idempotencia, concurrencia por conversación y procesamiento después del 200.
3. Acceso privilegiado a la base sin sesión (webhook y cron) y cómo se acota.
4. Máquina de estados del bot, con sus estados, sus mensajes y los límites de WhatsApp.
5. Disponibilidad y reserva sin doble reserva.
6. Google Calendar: forma de autenticarse, sincronización, formato de las citas manuales.
7. Bandeja, turno entre el bot y la persona, y coexistencia.
8. Cambios de esquema (migración nueva, solo hacia adelante) y RLS.
9. Plantillas que hay que enviar a Meta.
10. Plan de pruebas.
11. Plan de la Parte B en pasos con criterio de hecho y estimación.
12. Decisiones para Alí (máximo 8), cada una con tu recomendación.
13. Riesgos.

Termina con "Esperando aprobación de la Parte B." y detente.

## Parte B — Implementación (solo después de "aprobado")

Rama `feature/fase-1-agendar`. Commits pequeños. Lint, tipos, build y pruebas después de cada paso. Sigue los pasos aprobados en la auditoría.

## Reglas de esta fase

- WhatsApp solo con el número de pruebas de Meta y teléfonos de Alí. **El número del consultorio no se registra ni se toca** (`AGENTS.md`, regla 8).
- Google solo con un calendario de pruebas hasta que Alí autorice el del doctor.
- Base de datos: solo Supabase local. Una migración aplicada no se edita.
- Ningún dato real de pacientes. Ningún texto de mensaje, teléfono completo ni DUI en logs.
- No crear plantillas con el MCP de WhatsApp; Alí las envía desde WhatsApp Manager.
- No hagas push a `main`.

## Al terminar

Docs según [[CONVENTIONS]], entrada en [[CHANGELOG]] y reporte: qué se hizo, qué no se pudo verificar y qué decisiones siguen abiertas.
