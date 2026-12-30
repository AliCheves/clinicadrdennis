---
title: Planes y auditorías por fase
status: en-curso
scope: docs/plans/
last_updated: 2026-12-30
---

# Planes y auditorías por fase

Cada fase tiene tres piezas, igual que en el autódromo (auditoría de solo lectura antes de implementar):

1. **Plan** (`<fase>.md`): el contrato. Qué entra, qué no, cuándo está hecho.
2. **Auditoría** (`<fase>-auditoria.md`): la entrega de solo lectura de Claude Code antes de implementar. Termina con las decisiones que Alí debe tomar. Queda como registro histórico y no se vuelve a editar.
3. **Prompt** (`docs/prompts/NN-<fase>.md`): lo que se pega en Claude Code. Obliga a auditar, esperar "aprobado" e implementar.

## Fases

| Fase | Qué entrega | Plan | Estado |
|---|---|---|---|
| 0 — Cimientos | Repositorio, vault, landing pública, Supabase local, CI | [[fase-0-cimientos]] | Cerrada y desplegada |
| 0.5 — Esquema y panel base | Migraciones, RLS, cifrado del DUI, login y panel con datos ficticios | [[fase-0-5-esquema-y-panel]] | Fusionada el 2026-12-21; TOTP implementado el 2026-12-28 |
| 1 — Agendar | Bot de agendar, consultar y cancelar; sincronización con Calendar; bandeja de respuestas de la secretaria en el panel; coexistencia con la app del celular cuando Meta apruebe ([[0015-coexistencia-bot-y-celular]]) | [[fase-1-agendar]] ([[fase-1-auditoria]]) | Fusionada el 2026-12-21; ecos del celular implementados el 2026-12-30; falta activar cuentas |
| 2 — Recordatorios | Plantillas aprobadas, recordatorios a 2 días y el mismo día, confirmación | [[fase-2-recordatorios]] ([[fase-2-auditoria]]) | Implementada; falta activar cuentas y plantillas |
| 3 — Piloto | Pacientes reales con el consultorio, ajustes, capacitación | Por redactar | Planificada |
| 4 — Expediente clínico | Expediente y resumen para aseguradoras. Requiere validación legal antes | Por redactar | Planificada |

El panel base (Fase 0.5) se adelanta respecto al plan original para avanzar mientras Meta verifica el negocio ([[0014-panel-base-antes-del-bot]]).

## Plazo

El doctor marcó "1 a 2 semanas" y escribió que no tiene prisa y quiere buen trabajo ([[respuestas-doctor-cuestionario]]). Las estimaciones por fase se fijan en cada auditoría y se acuerdan con él.

## Conexiones

- [[INDEX]]
- [[README-prompts]]
- [[README-decisiones]]
- [[CHANGELOG]]
