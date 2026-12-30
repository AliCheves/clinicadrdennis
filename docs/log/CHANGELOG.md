---
title: Bitácora del proyecto
status: en-curso
scope: todo el proyecto
last_updated: 2026-12-30
---

# Bitácora del proyecto

Qué pasó y cuándo, más reciente arriba. Cada fase cerrada, decisión, cuenta creada, incidente o rotación de secretos deja una entrada. Sin secretos ni datos reales de pacientes. Los detalles largos van en `docs/log/sesiones/`.

## Formato

```
## AAAA-MM-DD — título corto
- Qué cambió o pasó
- Estado en que quedó
- Enlaces: [[doc]] [[adr]]
```

---

## 2026-12-30 — Cuentas del bot

- Creados el proyecto de Supabase (6 migraciones aplicadas, registro público apagado), el calendario "Citas consultorio" y su acceso OAuth. Dominio verificado en el Resend de Alí ([[environments-and-accounts]]).
- Variables puestas en Vercel, solo en producción. El login del panel ya abre; todavía no hay cuentas de usuario.
- Tareas de `pg_cron` creadas ([[runbook-activar-bot]] § 4). La sincronización con Calendar está por comprobar.
- El bot sigue apagado. Falta conectar el número de pruebas de Meta.

## 2026-12-30 — Respuestas desde el celular

- Cuando la secretaria contesta desde la app de WhatsApp Business, el mensaje aparece en el panel y el bot se pausa en esa conversación ([[whatsapp-integration]]).
- El bot vuelve 24 horas después de la última respuesta del consultorio, si no hay un caso abierto. Vale también para el panel. Regla provisional ([[0018-turno-entre-bot-y-celular]]).
- Migración `20261230000001_ecos_del_celular.sql`. Verificación: lint, tipos, Vitest 88/88, pgTAP 43/43, integración 20/20, Playwright del panel 12/12. Sin probar con un número real.
- El runbook de Meta sigue ahora la coexistencia; todavía describía registrar el número solo en la API ([[runbook-meta-whatsapp-setup]]).

## 2026-12-28 — Meta rechaza la dirección de Vercel

- La verificación del negocio no acepta `clinicadrdennis.vercel.app` por ser un dominio compartido. Se compró `drdennisflores.com` en Porkbun y ya sirve el sitio por https, con `www` redirigido. Por confirmar: a nombre de quién quedó. Pasos en [[runbook-activar-bot]] § 0.

## 2026-12-28 — Segundo paso del login

- El panel pide un código de una aplicación además de la contraseña. Obligatorio fuera de local ([[panel]]).
- La base también lo exige, porque la clave anónima es pública: una contraseña robada no permite leer pacientes por la API.
- Migración `20261228000002_dos_pasos.sql`, sin dependencias nuevas. Verificación: Vitest 85/85, pgTAP 43/43, Playwright del panel 12/12.

## 2026-12-28 — Datos del consultorio en el sitio

- Alí autorizó publicar nombre, titular, dirección y horario ([[landing]]). Hacen falta para la verificación de Meta.
- Teléfono y WhatsApp siguen sin publicarse. La especialidad tampoco está confirmada como campo, y mientras tanto el sitio lleva `noindex`.

## 2026-12-28 — Fase 2 implementada (recordatorios)

- Recordatorios dos días antes y el mismo día por WhatsApp y correo, con botones para confirmar, reprogramar y cancelar ([[reminders]]).
- Alerta pedida por el doctor: sin respuesta en 24 horas, caso para la secretaria. Cada caso nuevo le avisa por WhatsApp.
- Corregido: una cita sin vincular ahora se vincula al corregir su título en Calendar, y una cita confirmada que cambia de hora vuelve a pedir confirmación.
- Apagado por defecto (`RECORDATORIOS_ENABLED`). Nada se conectó a Meta, Google ni Resend, y las plantillas no se han enviado.
- Horas provisionales hasta que el doctor las confirme ([[0017-horas-de-recordatorios]]).
- Migración `20261228000001_fase_2_recordatorios.sql`. Verificación: lint, tipos, build, Vitest 83/83, pgTAP 40/40, integración 15/15. Playwright queda para CI.
- Enlaces: [[fase-2-recordatorios]] [[fase-2-auditoria]]

## 2026-12-21 — Fase 1 implementada (agendar por WhatsApp)

- Webhook de WhatsApp con firma HMAC e idempotencia; bot determinista para agendar, consultar, reprogramar y cancelar; registro de pacientes nuevos con consentimiento y DUI cifrado ([[whatsapp-integration]]).
- Disponibilidad con horario, excepciones, citas y `freeBusy` de Calendar; reserva sin doble cita del bot (`reservar_cita_bot()`); sincronización incremental, avisos push y cron ([[google-calendar-sync]]).
- Bandeja del panel: responder dentro de 24 horas y devolver al asistente ([[panel]]).
- Barreras antes del piloto: `BOT_ENABLED` y `WHATSAPP_TEST_NUMBERS`. Nada se conectó a Meta ni a Google.
- Migración `20261221000001_fase_1_agendar.sql`. Verificación: lint, tipos, build, Vitest 73/73, pgTAP 37/37, integración 6/6. Playwright queda para CI.
- Pasos de cuentas pendientes: [[runbook-activar-bot]].
- Enlaces: [[fase-1-agendar]] [[fase-1-auditoria]]

## 2026-12-21 — Fase 0.5 fusionada y franja nominal

- PR #6 (Fase 0.5) revisado y fusionado en `main`, con los cuatro chequeos de CI en verde. Las decisiones D1 a D8 de [[fase-0-5-auditoria]] quedan vigentes.
- Capacidad: Alí confirma que las consultas duran más o menos según el paciente. La franja de 30 minutos es nominal y la secretaria puede sobreagendar en Calendar ([[0016-franja-nominal-de-30-minutos]]).
- Enlaces: [[0016-franja-nominal-de-30-minutos]] [[respuestas-doctor-cuestionario]]

## 2026-12-01 — Pulida visual del panel

- Pedido del doctor en la demo: pulir colores y diseño. Barra lateral con íconos, paleta más fría solo para el panel (`.zona-panel`; la landing no cambia), franja de color por estado en cada cita, insignias con punto, totales en rejilla, jerarquía de botones en Casos y login con la misma paleta ([[panel]]).
- `getStaff()` con `connection()`: elimina el aviso de Next por `Date.now()` durante el prerender. El aviso ya existía antes del rediseño.
- Verificación: lint, tipos y build ✓; Vitest 18/18; Playwright del panel 11/11 (con axe AA y 375 px); landing 24/24.
- Incidente local: iCloud volvió a desalojar unos 16 700 archivos del proyecto (disco al 95 %). Se recuperó reiniciando `bird` y reinstalando `node_modules` ([[testing-local-supabase]]).

## 2026-12-01 — Reunión con el doctor y propuesta de coexistencia

- Demostración del 2026-11-26: al doctor le gustó el panel. Pidió pulir colores y diseño.
- Respuestas registradas en [[respuestas-doctor-cuestionario]] § Reunión del 2026-11-26:
  - Capacidad sin cerrar.
  - Cuenta Gmail del calendario indicada (fuera del repo).
  - Requisito nuevo: alerta cuando el paciente no responde al recordatorio.
  - El Excel de pacientes llegará pronto.
  - Siguen abiertas: nombre legal, datos de la web, hora de los recordatorios, corte y plazo.
- El doctor pidió usar el número en forma dual (bot y secretaria) y en varios dispositivos. ADR-0015 **aceptado** por Alí el 2026-12-01: coexistencia como meta, con la bandeja del panel como base y la opción C de ADR-0011 como respaldo ([[0015-coexistencia-bot-y-celular]]).

## 2026-11-25 — Fase 0.5: esquema, RLS, DUI cifrado y panel con datos ficticios

- Auditoría entregada y aprobada por Alí con D1 a D8 ([[fase-0-5-auditoria]]). Trabajo en `feature/fase-0-5-esquema-y-panel`.
- **Base de datos** ([[supabase-schema]], ahora `en-curso`):
  - Dos migraciones: 12 tablas con los cambios de la auditoría, más el horario y los tipos de cita del doctor.
  - RLS por rol. `anon` sin acceso.
  - Columna del DUI sin `SELECT`; `doctor_get_dui()` registra en la auditoría en la misma transacción; `log_audit()` no se puede suplantar.
  - 28 pruebas pgTAP.
- **Cifrado** (`src/lib/crypto/`): AES-256-GCM con IV aleatorio y HMAC-SHA256 para duplicados, con 9 pruebas unitarias.
- **Login y panel** ([[panel]]):
  - Supabase Auth con acciones de servidor; `requireStaff()` en cada página y acción.
  - Pantallas: semana del doctor, agenda, casos (asignar y cambiar estado), sin vincular, pacientes con DUI auditado y vista previa de conversaciones (D4).
  - `/login` y `/panel` responden 404 sin Supabase (D5), comprobado con un build sin variables.
- **Semilla de demostración** solo local (`npm run db:demo`): 40 "Paciente de Prueba", unas 120 citas de cinco semanas, recordatorios, 8 conversaciones y 6 casos, con tres barreras.
- **Pruebas:**
  - 11 pruebas de Playwright del panel por rol: el DUI no aparece en el HTML de la secretaria, el revelado del doctor queda auditado, 375 px y axe AA.
  - Trabajo nuevo de CI con Supabase local.
- **Decisiones:**
  - [[0002-runtime-del-backend]] aceptado, opción B.
  - [[0014-panel-base-antes-del-bot]] aceptado.
- Next.js pasó a 16.4.6 por avisos de seguridad sobre caché y cookies.
- **Incidente de entorno:** iCloud había desalojado archivos del repositorio (`node_modules`, `.next`, `.git`) y colgaba `tsc`, `npx` y `git push`. Se regeneró y descargó todo; la nota está en [[testing-local-supabase]].
- **Pendiente:**
  - Autenticación en dos pasos (TOTP), antes de la Fase 3.
  - Capacidad por franja y demás preguntas al doctor ([[guion-demo-doctor]]).
- Enlaces: [[panel]] [[supabase-schema]] [[security-and-privacy]] [[guion-demo-doctor]]

## 2026-11-25 — ADR-0011 aceptado: número solo en la API y bandeja en el panel

- Alí confirmó que el número del consultorio ya está en la app WhatsApp Business desde octubre y que se usa a diario con pacientes.
- Decisión (opción C): el número pasa solo a la Cloud API, sin coexistencia, y la secretaria responde desde una bandeja de respuestas en el panel. **La bandeja entra al MVP, en la Fase 1.**
- El número no se registra en la API hasta que el webhook y la bandeja estén listos. El corte se planifica con el doctor y la secretaria y lo autoriza Alí ese día.
- Documentos actualizados:
  - [[0011-numero-whatsapp-coexistencia]] (aceptado)
  - [[README-decisiones]]
  - [[whatsapp-integration]]
  - [[environments-and-accounts]]
  - [[modules-overview]]
  - [[README-planes]]
  - [[runbook-meta-whatsapp-setup]]
  - [[respuestas-doctor-cuestionario]]
  - [[INDEX]]
- Enlaces: [[0011-numero-whatsapp-coexistencia]]

## 2026-11-25 — Número de WhatsApp elegido; coexistencia en estudio

- Alí confirmó que el número del consultorio será el de WhatsApp Business y que no es el personal del doctor. Hoy está activo en la app de WhatsApp.
- No se registró en la API: el MCP de WhatsApp no admite coexistencia y lo habría sacado de la app.
- Según la documentación de Meta, la coexistencia exige:
  - la app WhatsApp Business v2.24.17 o superior;
  - Embedded Signup implementada por un Tech Provider o Solution Partner;
  - un webhook funcionando.
- Siguiente paso manual: pasar el número a la app WhatsApp Business, con respaldo previo de los chats.
- La forma de conexión se decide en la Fase 1 ([[0011-numero-whatsapp-coexistencia]]).
- La landing sigue sin mostrar teléfono ni WhatsApp (`confirmado: false`) hasta que Alí decida publicarlos.
- Enlaces: [[0011-numero-whatsapp-coexistencia]] [[runbook-meta-whatsapp-setup]]

## 2026-11-25 — App de Meta creada y conectada al portafolio

- El perfil del portafolio del doctor en Meta quedó completo: nombre legal, dirección y sitio web `https://clinicadrdennis.vercel.app`. Sigue sin verificar.
- Con el MCP `meta-devtools` se creó la app "Citas Consultorio Dr Flores" (App ID 1517454403604135, modo desarrollo). Se conectó al portafolio 1671046891334842 y se le agregó el caso de uso WhatsApp Business Messaging.
- La primera cuenta de Facebook no estaba registrada como desarrolladora; se usó otra cuenta de Alí que administra el portafolio.
- No se agregó ni registró ningún número y no se enviaron mensajes ([[0011-numero-whatsapp-coexistencia]]).
- Pendiente:
  - Verificación del negocio.
  - Decisión del número.
  - Webhook.
  - Usuario del sistema y token permanente ([[runbook-rotar-token]]).
- Enlaces: [[environments-and-accounts]] [[runbook-meta-whatsapp-setup]] [[whatsapp-integration]]

## 2026-11-25 — MCP de Meta para WhatsApp Business

- Se añadió `.mcp.json` con el servidor `whatsapp-business` (`https://mcp.facebook.com/whatsapp_business_tools`). El login es OAuth y no hay secretos en el repositorio.
- Uso permitido desde Claude Code: leer, y editar la información del negocio y el perfil. Enviar mensajes, registrar números o crear plantillas requiere aprobación explícita de Alí (`AGENTS.md`, regla 8).
- Enlaces: [[whatsapp-integration]] [[0011-numero-whatsapp-coexistencia]]

## 2026-11-25 — Landing desplegada en Vercel

- PR #1 de la Fase 0 fusionado en `main`.
- Proyecto de Vercel `clinicadrdennis` (plan Hobby) conectado a `AliCheves/clinicadrdennis`, rama `main`, Node 24.x, sin variables de entorno. URL: `https://clinicadrdennis.vercel.app`.
- Incidente menor: al importar, Vercel creó un repositorio copia (`AliCheves/dashdrdennis`) y un proyecto con ese nombre, con Node 26.x. Se renombró el proyecto, se conectó al repositorio correcto, se fijó Node 24.x y se desplegó desde `main`. El repositorio copia queda para que Alí lo archive. El aviso quedó en [[runbook-desplegar-landing]].
- Verificado en vivo:
  - `/`, `/privacidad`, `/terminos` y `/robots.txt` responden 200.
  - `noindex, nofollow` y aviso de borrador visibles.
  - Ningún dato sin confirmar, sin recursos de terceros ni cookies.
- Herramientas de Alí: CLI de Vercel y plugin de Vercel para Claude Code, a nivel de usuario. El MCP de Vercel está registrado y falta autorizarlo. La telemetría del plugin solo envía uso diario y nombres de skills (se apaga con `VERCEL_PLUGIN_TELEMETRY=off`).
- Pendiente: poner la URL en Meta y confirmar los datos del consultorio con el doctor. Hobby es solo para uso no comercial: hay que pasar a Pro u otro host antes de atender pacientes reales.
- Enlaces: [[runbook-desplegar-landing]] [[environments-and-accounts]] [[landing]]

## 2026-10-20 — Fase 0 implementada: landing, Supabase local y CI

- Auditoría de solo lectura entregada y aprobada por Alí, con las decisiones D1 a D8 ([[fase-0-auditoria]]). Alí hizo el primer commit en `main`; el trabajo va en `feature/fase-0-cimientos`.
- App Next.js 16 (App Router, TypeScript, Tailwind 4, ESLint) con la estructura de `AGENTS.md`, puertas vacías por módulo, `.env.example` sin valores y `.nvmrc` con Node 24. `agentRules: false` evita que `next dev` reescriba `AGENTS.md`.
- Landing pública `/`, `/privacidad` y `/terminos` ([[landing]]):
  - Todos los datos del consultorio con `confirmado: false`, así que la página muestra "Información en actualización" y lleva `noindex`.
  - Teléfono y WhatsApp sin valor hasta resolver [[0011-numero-whatsapp-coexistencia]]; el número del consultorio no aparece en el código.
  - Borradores legales con aviso visible y responsable "Pendiente de confirmar".
  - Sin analítica, cookies ni recursos de terceros.
- Supabase local con la CLI como dependencia de desarrollo, en puertos 554xx para convivir con el del autódromo ([[testing-local-supabase]]). Sin esquema.
- Pruebas:
  - Vitest para el filtro de datos confirmados.
  - Playwright a 375 px: carga sin errores, sin scroll horizontal, axe WCAG A/AA en claro y oscuro, sin terceros, `noindex` y ningún dato sin confirmar en el HTML.
  - CI en GitHub Actions en cada PR, con un trabajo aparte de Playwright (solo Chromium, con caché).
- Despliegue pendiente: Alí conecta Vercel Hobby siguiendo [[runbook-desplegar-landing]]. Hobby es solo para uso no comercial; hay que pasar a Pro u otro host antes de atender pacientes reales ([[environments-and-accounts]]).
- Enlaces: [[fase-0-cimientos]] [[landing]] [[testing-local-supabase]] [[runbook-desplegar-landing]]

## 2026-10-20 — Portafolio de Meta creado, vault y prompts

- En la clínica: el número de WhatsApp es estándar; se indicó pasarlo a WhatsApp Business. Queda por confirmar si se hizo y si es el número personal del doctor o una línea del consultorio.
- Se creó el portafolio de negocio de Meta con la cuenta del doctor: "Clínica de Reumatología Dr. Dennis Flores".
- Meta exige una URL de sitio web válida para guardar la información del negocio; se resuelve con la landing de [[fase-0-cimientos]]. Pendiente alinear el nombre legal con los documentos.
- Se creó este vault, tomando como modelo el del autódromo ([[0013-documentacion-como-vault]]), y los prompts de las fases 0 y 0.5.
- Al releer el PDF del doctor se corrigieron suposiciones previas: cancelación con 24 horas (no 2 a 4), agendar hasta 2 semanas adelante, la secretaria responde desde el mismo número, se pide fecha de nacimiento, el plazo marcado fue "1 a 2 semanas" y no está confirmado que exista un Excel de pacientes. Detalle en [[respuestas-doctor-cuestionario]].
- Enlaces: [[INDEX]] [[0011-numero-whatsapp-coexistencia]] [[runbook-meta-whatsapp-setup]]

## 2026-10-10 — Cuestionario respondido y propuesta entregada

- El doctor respondió el cuestionario de 16 preguntas ([[respuestas-doctor-cuestionario]]).
- Se entregó la propuesta de proyecto: monolito modular, esquema de 12 tablas, stack del panel, 10 decisiones cerradas, riesgos y plan por fases (documento en claude.ai: <https://claude.ai/code/artifact/ac6ea241-dbbd-4977-b1ae-7a292ce9d0a3>).
- Enlaces: [[README-decisiones]]
