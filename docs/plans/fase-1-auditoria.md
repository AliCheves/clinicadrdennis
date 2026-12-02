---
title: Fase 1 — Auditoría (solo lectura)
status: en-curso
scope: webhook de WhatsApp, bot, disponibilidad y reserva, Google Calendar, bandeja, esquema
last_updated: 2026-12-02
verified_commit: b5cddb8
---

# Fase 1 — Auditoría (solo lectura)

Entrega de la Parte A de [[02-fase-1-agendar]] contra el contrato [[fase-1-agendar]]. No se instaló nada, no se aplicó ninguna migración y no se llamó a Meta ni a Google para escribir. Una vez aprobada, queda como registro histórico.

Leídos:
- `AGENTS.md`, [[INDEX]], [[CONVENTIONS]], [[agents]], [[modules-overview]];
- [[whatsapp-integration]], [[google-calendar-sync]], [[supabase-schema]], [[security-and-privacy]], [[panel]], [[reminders]];
- los ADR 0002 a 0015;
- [[respuestas-doctor-cuestionario]], con la reunión del 2026-11-26;
- el código de `feature/fase-0-5-esquema-y-panel` @ `b5cddb8`.

Se consultó la documentación de Meta sobre coexistencia y Tech Provider (2026-12-01).

**Estado del código.** `src/lib/whatsapp/`, `src/lib/google/` y `src/lib/email/` están vacíos. `src/modules/sync` y `src/modules/reminders` son puertas vacías. `agenda`, `patients` y `conversation` solo leen ([[panel]]). No existe `src/app/api/`. El PR #6 (Fase 0.5) sigue abierto, con la CI en verde.

---

## 1. Requisitos previos externos

| # | Qué | Quién | Para cuándo | Notas |
|---|---|---|---|---|
| P1 | Fusionar el PR #6 | Alí | Antes del paso B1 | La Fase 1 parte de ese código |
| P2 | Número de pruebas de Meta en la app 1517454403604135 (API Setup), con 1 a 5 teléfonos de Alí como destinatarios | Alí, en el panel de Meta | B3 | Token temporal de 24 h para empezar. El usuario del sistema llega después |
| P3 | `WHATSAPP_APP_SECRET` y `WHATSAPP_VERIFY_TOKEN` en `.env.local` | Alí | B3 | Nunca en el repo ni en el chat |
| P4 | Proyecto de Google Cloud con la Calendar API y una **cuenta de servicio** (D2). Un **calendario de pruebas** en una cuenta de Alí, compartido con esa cuenta con "Hacer cambios en eventos" | Alí, con mi guía paso a paso | B6 | El calendario del doctor se conecta solo cuando Alí lo autorice |
| P5 | Túnel HTTPS hacia el equipo local (`cloudflared`) para que Meta llegue al webhook local (D1) | Yo lo dejo como script; Alí lo corre | B3 | Sin datos en la nube |
| P6 | Enviar a aprobación las plantillas de la §9 desde WhatsApp Manager | Alí | En cuanto se aprueben los textos | Meta tarda de horas a días |
| P7 | Iniciar la verificación del negocio en Meta ([[0015-coexistencia-bot-y-celular]]) | Alí, con documentos del consultorio | En paralelo | No bloquea esta fase |
| P8 | Liberar espacio en disco y sacar el repo de iCloud ([[testing-local-supabase]]) | Alí | Cuanto antes | Ya rompió el entorno dos veces |

## 2. Webhook de WhatsApp

Ruta `src/app/api/whatsapp/webhook/route.ts` (Route Handler, runtime Node, [[0002-runtime-del-backend]] opción B):

1. **GET:** compara `hub.verify_token` con `WHATSAPP_VERIFY_TOKEN` en tiempo constante y devuelve `hub.challenge`.
2. **POST:**
   1. Lee el cuerpo **sin modificar** (`request.text()`).
   2. Valida `X-Hub-Signature-256` con HMAC-SHA256 y `WHATSAPP_APP_SECRET`, con `timingSafeEqual`. Sin firma válida responde 401 y no registra el cuerpo.
   3. Valida la forma del payload con un esquema estricto (D8: `zod`).
   4. Responde 200 de inmediato y procesa con `after()` de `next/server`.
3. **Idempotencia:** inserta el mensaje entrante con `wa_message_id` único (`on conflict do nothing`). Si ya existía, no hace nada más. Los estados de entrega (`statuses`) solo actualizan `messages.delivery_status`.
4. **Concurrencia por conversación:** cada evento se procesa dentro de una función SQL que toma un bloqueo asesor por `wa_phone`. Dos mensajes seguidos del mismo paciente no corren la máquina de estados en paralelo.
5. **Orden:** si llega un mensaje con `timestamp` anterior al último procesado, se guarda pero no cambia el estado.
6. **Logs:** solo id de conversación, tipo de evento y resultado. Nunca el texto, el teléfono completo ni el DUI ([[security-and-privacy]]).

`src/lib/whatsapp/` contiene:
- `firma.ts` (verificar la firma);
- `payload.ts` (tipos y esquema);
- `enviar.ts`: texto, botones, lista y plantilla, con `fetch` a la Graph API y versión fija en una constante;
- `index.ts`.

El envío pasa por una interfaz `EnviadorWhatsApp`. Las pruebas usan un falso que registra lo enviado: nunca se llama a Meta en CI.

## 3. Acceso a la base sin sesión

El webhook y los cron no tienen usuario. Hay dos caminos: la clave de servicio (sin RLS) o funciones `SECURITY DEFINER` llamadas con la clave anónima.

**Recomendación (D3): clave de servicio acotada, más funciones SQL para lo crítico.**
- `src/lib/supabase/service.ts` con `import "server-only"`. Solo lo importan `src/app/api/**` y los módulos que procesan eventos.
- Una regla de ESLint (`no-restricted-imports`) prohíbe importarlo desde `src/app/(panel)` y `src/app/(auth)`.
- La reserva, la cancelación y el procesamiento de cada evento son funciones SQL transaccionales (§5). El código de la aplicación no arma esas transacciones a mano.
- La clave de servicio **nunca** descifra el DUI: el cifrado sigue en `src/lib/crypto`, y solo `patients` escribe `dui_encrypted`.

## 4. Máquina de estados del bot

Función pura `siguiente(estado, contexto, evento) → { estado, contexto, salidas[] }` en `src/modules/conversation/bot/`. La parte con efectos (enviar, reservar, crear caso) la ejecuta un "intérprete" fuera de la función. Así cada flujo se prueba sin red.

Textos en `src/config/content/bot.ts` (regla de no meter datos estáticos en el código). Nada clínico ([[0009-datos-sensibles]]).

| Estado | Mensaje | Entrada esperada |
|---|---|---|
| `inicio` | Saludo y, si es nuevo, aviso de privacidad con botones Acepto / No acepto | Botón |
| `menu` | Lista: Agendar · Mi cita · Reprogramar o cancelar · Hablar con la clínica | Fila de lista |
| `elegir_paciente` | Si el teléfono tiene varios pacientes: "¿Para quién es?" (lista con nombres más "Otra persona") | Fila |
| `alta_nombre` → `alta_nacimiento` → `alta_dui` → `alta_correo` | Datos del paciente nuevo (D4). DUI y correo con botón "Omitir" | Texto validado |
| `tipo_cita` | "¿Ya consultó antes con el doctor?" Sí → Control · No → Primera vez | Botón |
| `elegir_dia` | Lista de hasta 10 días con espacio dentro de 14 días | Fila |
| `elegir_hora` | Lista de las horas libres de ese día (máximo 10 filas) | Fila |
| `confirmar` | Resumen (día, hora, tipo, nombre) con Confirmar / Cambiar | Botón |
| `mi_cita` | Próxima cita, con Reprogramar / Cancelar si faltan más de 24 h | Botón |
| `cancelar_confirmar` | "¿Seguro?" Sí / No | Botón |
| `humano` | "Una persona del consultorio le responderá." El bot se calla (§7) | — |

Reglas:
- **Texto libre que no entiende:** repite las opciones. A la segunda vez seguida crea un caso (`no_entendido`).
- **Palabras clave** en cualquier estado: "menú", "hola", "inicio" vuelven al menú. "Persona", "secretaria", "humano" pasan a `humano`.
- **Expiración:** si pasan 30 minutos sin respuesta en medio de un flujo, el siguiente mensaje empieza desde el menú.
- **Reprogramar** = cancelar la cita vieja y reservar la nueva, en ese orden **dentro de una sola transacción**. Si falla la reserva nueva, la vieja queda intacta.
- **Menos de 24 horas:** "Para cambios con menos de 24 horas, el consultorio le contactará", y se crea el caso `cancelar_menos_24h`.
- **Límites de WhatsApp** (verificar en la documentación vigente al implementar): lista de 10 filas como máximo, título de fila de 24 caracteres, hasta 3 botones de respuesta de 20 caracteres. Los nombres largos se recortan con el teléfono enmascarado como desempate.

Se descartaron **WhatsApp Flows** (formularios de varias pantallas): exigen diseñar y publicar Flows en Meta, son más difíciles de probar en local y no ayudan con la coexistencia. Se pueden reconsiderar después.

## 5. Disponibilidad y reserva

**Cálculo de franjas** (`agenda`, función pura, ya parcialmente en `armarAgenda`):
- franjas de `availability_rules` vigentes para el día;
- menos `availability_exceptions` de tipo bloqueo;
- menos lo ocupado.

"Ocupado" son las citas de la base con estado `programada` o `confirmada`, más los eventos de Calendar que no son citas (por ejemplo, "Congreso"). Por [[0003-calendar-fuente-de-verdad]], un evento cualquiera en Calendar bloquea la franja que toca.

Reglas de la oferta (D5):
- de hoy a 14 días;
- no se ofrecen franjas que empiecen en menos de 2 horas;
- capacidad por franja de `slot_capacity`: hoy 1, hasta que el doctor responda.

**Reserva sin doble reserva:**

1. Función SQL `agenda_reservar(paciente, tipo, inicio, origen)`, `SECURITY DEFINER`, en una transacción:
   1. `pg_advisory_xact_lock(hash(inicio))`;
   2. vuelve a contar las citas activas que se cruzan con la franja y compara con la capacidad;
   3. inserta la cita como `programada`, con `google_event_id` nulo;
   4. si no cabe, devuelve "ocupada" y el bot ofrece otras horas.
2. Después de confirmar la transacción, `sync` crea el evento en Calendar y guarda `google_event_id`. Antes vuelve a consultar el rango en Calendar.
   - Si apareció un evento manual en ese hueco, la cita queda en el panel como conflicto y se crea un caso. Se le avisa al paciente que el consultorio confirmará.
   - Ese caso es raro (requiere que la secretaria escriba en Calendar en el mismo segundo) y queda visible, en vez de bloquear al paciente.
3. Si Google falla, la cita queda con `google_event_id` nulo. Un reintento del cron la sube. El panel la marca "pendiente de Calendar".

Prueba obligatoria: dos llamadas concurrentes a `agenda_reservar` para la misma franja con capacidad 1 → exactamente una gana (pgTAP más una prueba de Vitest con dos conexiones).

## 6. Google Calendar

**Autenticación (D2): cuenta de servicio, no OAuth con refresh token.**
- Una app OAuth sin verificar por Google, en modo "Testing", emite refresh tokens que **vencen a los 7 días**. Verificarla exige revisión de Google. Una cuenta de servicio con el calendario compartido ("Hacer cambios en eventos") no vence ni pide consentimiento.
- Variables nuevas: `GOOGLE_SERVICE_ACCOUNT_EMAIL` y `GOOGLE_SERVICE_ACCOUNT_KEY` (la clave privada), más `GOOGLE_CALENDAR_ID`. Salen `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `GOOGLE_REFRESH_TOKEN`.
- Cliente: `google-auth-library` (firma el JWT) y `fetch` a la API REST de Calendar. Sin `googleapis`, que es mucho más pesado.
- La clave privada es un secreto de nivel alto: va en `.env.local` y en el host, nunca en el repo. Se rota con [[runbook-rotar-token]].

**Sincronización:**
- **Incremental** con `syncToken` en `calendar_sync_state`. Con un 410, sincronización completa de −7 a +60 días.
- **Disparo:**
  - En local, a mano (`npm run sync:calendar`) y en cada consulta de disponibilidad, si la última sincronización tiene más de 60 segundos.
  - En producción: `pg_cron` cada 5 minutos ([[0002-runtime-del-backend]]) y avisos push (`events.watch`). Los avisos push necesitan una URL pública estable; quedan para el despliegue (Fase 3). El sondeo basta para el volumen del consultorio (unas 44 citas por semana).
- Cada evento creado por el sistema lleva `extendedProperties.private.appointmentId`.

**Citas manuales** (formato de [[google-calendar-sync]]: `Nombre · Teléfono · Tipo`):
- El parser acepta `·`, `-` o `|` como separador y teléfono con o sin `+503`, guiones o espacios. El tipo se reconoce por "control" o "primera".
- Se vincula a un paciente si el teléfono coincide y el nombre se parece. Si el teléfono es nuevo, se crea el paciente con `source = 'calendario'`. Hace falta añadir ese valor al `CHECK`: ver la §8.
- Si no se puede interpretar, la cita queda "sin vincular", con `calendar_title`.
- Eventos de todo el día y eventos fuera del horario de consulta: bloquean, pero no son citas.

**Vincular desde el panel** (nuevo): en "Sin vincular", elegir un paciente existente (búsqueda) o crear uno (nombre y teléfono). Pasa por `agenda` y queda en `audit_log`.

## 7. Bandeja, turno y coexistencia

**Bandeja** (`/panel/conversaciones`):
- Caja de texto para responder:
  - dentro de 24 horas desde `last_inbound_at`, texto libre;
  - fuera de esa ventana, solo la plantilla `seguimiento_consultorio` (§9), con un botón que lo explica.
- Cada respuesta se guarda con `sent_by` y `sent_via = 'panel'`.
- Botones "Devolver al asistente" y "Marcar caso resuelto".
- Actualización cada 15 segundos con `router.refresh()`. Realtime de Supabase se puede agregar después si hace falta.
- El aviso de caso nuevo a la secretaria se manda por plantilla a `staff_users.phone_e164`. En desarrollo, solo a teléfonos de Alí.

**Turno entre el bot y la persona (D6):**
- El bot **no responde** si la conversación tiene un caso `abierto` o `en_curso`, o si alguien del personal escribió en las últimas 12 horas (`conversations.bot_paused_until`).
- Los mensajes del paciente se guardan y aparecen en la bandeja con la marca "Necesita atención".
- El paciente puede escribir "menú" para volver al asistente. Eso reactiva el bot y deja una nota en la bandeja.
- "Devolver al asistente" o resolver el caso también lo reactivan.

**Coexistencia** ([[0015-coexistencia-bot-y-celular]]):
- Desde ya, el webhook acepta `smb_message_echoes`: lo que la secretaria escriba desde la app del celular se guarda como saliente con `sent_via = 'app'` y pausa el bot igual que una respuesta del panel.
- `history` y `smb_app_state_sync` se registran y se ignoran por ahora.
- Embedded Signup (versión 4), la suscripción a esos campos en la app y el alta del número quedan fuera de esta fase. Requieren la verificación del negocio y App Review como Tech Provider.

## 8. Cambios de esquema

Una migración nueva, `2026120xxxxxxx_fase_1.sql`, solo hacia adelante. Por ahora no hay datos en ninguna nube.

| Cambio | Para qué |
|---|---|
| `conversations.bot_paused_until timestamptz` | Turno entre el bot y la persona (§7) |
| `conversations.last_processed_at timestamptz` | Orden de los eventos (§2) |
| `messages.sent_via text CHECK (sent_via IN ('bot','panel','app'))`, nulo en los entrantes | Distinguir quién envió. Reemplaza deducirlo de `sent_by` |
| `messages.kind`: añadir `interactivo`, `estado`, `eco` y `otro` al `CHECK` | Payloads reales del webhook |
| `patients.source`: añadir `calendario` al `CHECK` | Pacientes creados desde una cita manual |
| `appointments.sync_status text CHECK (sync_status IN ('ok','pendiente','conflicto'))`, por defecto `ok` | Citas que todavía no llegan a Calendar o chocan (§5) |
| Funciones `agenda_reservar`, `agenda_cancelar` y `agenda_reprogramar` (`SECURITY DEFINER`, con bloqueo asesor) | Reserva sin doble reserva |
| Función `conversation_procesar_entrante(...)` con bloqueo por `wa_phone` | Idempotencia y orden (§2) |
| Índice `appointments (starts_at, ends_at) WHERE status IN ('programada','confirmada')` | Conteo de choques |

**RLS:**
- Las funciones nuevas se conceden solo a `service_role`, salvo `agenda_reprogramar` y `agenda_cancelar`, que el personal también puede usar desde el panel. Esas vuelven a verificar `is_staff()`.
- La secretaria puede insertar mensajes salientes, como ya permite `messages_insert`. Se agrega un `CHECK` de que `sent_by` sea su propio `staff_users.id`.
- Pruebas pgTAP nuevas para cada concesión.

[[supabase-schema]] se actualiza con todo esto.

## 9. Plantillas de Meta

Categoría utilidad, español. Sin datos clínicos ni especialidad. Alí las envía desde WhatsApp Manager (regla de la fase). Las de recordatorio se adelantan para que Meta las apruebe antes de la Fase 2.

| Nombre | Texto propuesto | Variables | Fase |
|---|---|---|---|
| `aviso_caso_pendiente` | "Hay un caso nuevo en el panel del consultorio: {{1}}. Revíselo cuando pueda." | 1: motivo corto (p. ej. "cancelación con menos de 24 h") | 1 |
| `seguimiento_consultorio` | "Hola {{1}}, le escribimos del consultorio para dar seguimiento a su mensaje. Responda a este chat para continuar." | 1: nombre | 1 |
| `recordatorio_2_dias` | "Hola {{1}}, le recordamos su cita el {{2}} a las {{3}}. ¿Nos confirma su asistencia?" Botones: Confirmar · Reprogramar · Cancelar | nombre, fecha, hora | 2 |
| `recordatorio_dia_cita` | "Hola {{1}}, le esperamos hoy a las {{2}}. ¿Confirma su asistencia?" Botones: Confirmar · Cancelar | nombre, hora | 2 |

No incluyen el nombre del consultorio ni la dirección mientras no estén confirmados (`AGENTS.md`, regla 9). El remitente ya identifica al negocio.

## 10. Plan de pruebas

- **Vitest** (sin red):
  - firma del webhook (válida, inválida, cuerpo alterado);
  - parser del payload;
  - máquina de estados: cada flujo de la §4, entradas inválidas, expiración, palabras clave, turno humano;
  - cálculo de franjas: excepciones, capacidad, 14 días, 2 horas, Calendar ocupado;
  - parser de títulos manuales (válidos, raros, vacíos).
- **pgTAP:**
  - `agenda_reservar` respeta la capacidad;
  - concesiones por rol de las funciones nuevas;
  - `sent_by` propio;
  - CHECK nuevos.
- **Concurrencia:** dos reservas simultáneas, exactamente una gana.
- **Integración local** (Playwright o Vitest contra el servidor local):
  - POST firmados al webhook simulan una conversación completa;
  - el enviador falso y un Calendar falso en memoria permiten verificar lo enviado y los eventos creados;
  - la bandeja responde y el bot calla.
- **Manual con Meta y Google reales**, con el número de pruebas, teléfonos de Alí y el calendario de pruebas: el guion de la definición de hecho de [[fase-1-agendar]]. Se registra en `docs/log/sesiones/`.
- **CI:** todo menos lo manual. Nada en CI llama a Meta ni a Google.

## 11. Plan de la Parte B

Rama `feature/fase-1-agendar` desde `main` con la Fase 0.5. Estimación en días de trabajo efectivo.

| Paso | Qué | Hecho cuando | Días |
|---|---|---|---|
| B1 | Migración de la §8, tipos y pgTAP | `db reset` limpio, pgTAP en verde, incluida la concurrencia | 1 |
| B2 | Disponibilidad y reserva en `agenda` (franjas, reglas D5, funciones SQL) | Vitest y pgTAP; el panel "Agenda" usa el mismo cálculo | 1,5 |
| B3 | `src/lib/whatsapp` y webhook (firma, payload, idempotencia, `after()`), cliente de servicio acotado, script del túnel | El webhook verifica con Meta a través del túnel y guarda un mensaje del número de pruebas | 1,5 |
| B4 | Máquina de estados y el intérprete; alta de pacientes con DUI cifrado y consentimiento | Conversación completa simulada en Vitest | 2,5 |
| B5 | Prueba manual del bot con Meta (agendar, consultar, reprogramar, cancelar, hablar con la clínica) | Guion manual en verde, registrado | 0,5 |
| B6 | `src/lib/google` (cuenta de servicio) y `sync` (crear, mover, cancelar, incremental, parser manual, conflicto) | Calendar falso en Vitest; con el calendario de pruebas real, ida y vuelta | 2 |
| B7 | Bandeja (responder, ventana de 24 h, plantilla, turno, devolver al asistente), aviso a la secretaria, ecos de coexistencia | Playwright: responde y el bot calla; prueba manual con un teléfono de Alí | 2 |
| B8 | Vincular desde "Sin vincular" | Playwright por rol | 0,5 |
| B9 | Docs, CHANGELOG y reporte | Definición de hecho de [[fase-1-agendar]] | 0,5 |

**Total: unos 12 días de trabajo**, más la espera de Meta por las plantillas, que no bloquea hasta B7. Con el doctor se puede hablar de "unas 3 semanas" para tener el bot listo para el piloto. La Fase 2 (recordatorios) y la Fase 3 (piloto) van después.

## 12. Decisiones para Alí

| # | Decisión | Recomendación |
|---|---|---|
| D1 | Entorno para probar con Meta: **túnel a Supabase local** o un proyecto de Supabase en la nube | **Túnel** (`cloudflared`): cumple la regla de solo base local y no crea otro proyecto. Contra: el túnel tiene que estar abierto mientras se prueba |
| D2 | Google: **cuenta de servicio** con el calendario compartido, u OAuth con refresh token | **Cuenta de servicio**: no vence a los 7 días ni requiere verificar una app de Google. Para desarrollo, un calendario de pruebas tuyo |
| D3 | Acceso sin sesión: **clave de servicio acotada** más funciones SQL para lo crítico, o solo funciones `SECURITY DEFINER` | **Clave de servicio acotada** (`server-only`, regla de ESLint) y funciones SQL para reservar, cancelar y procesar eventos |
| D4 | Datos del paciente nuevo en el bot | Nombre, fecha de nacimiento, DUI y correo. **DUI y correo con "Omitir"**: si falta el DUI, la secretaria lo completa en consulta. Consentimiento antes de pedir cualquier dato |
| D5 | Reglas de la oferta | Hasta 14 días; nada que empiece en menos de 2 horas; capacidad 1 hasta que el doctor responda; el tipo de cita se decide con "¿Ya consultó antes?" |
| D6 | Turno del bot | El bot se calla con un caso abierto o en curso, o 12 horas después de una respuesta del personal (panel o celular). "Menú" lo reactiva |
| D7 | Plantillas | Aprobar los textos de la §9 y enviarlas ya, incluidas las dos de recordatorio de la Fase 2 |
| D8 | Dependencias nuevas | `zod` (validar payloads), `google-auth-library` (JWT de la cuenta de servicio), `server-only`. Versiones exactas fijadas. Nada más |

## 13. Riesgos

| Riesgo | Mitigación |
|---|---|
| Doble reserva entre el bot y la secretaria | Bloqueo asesor y conteo en una transacción; nueva revisión en Calendar; estado `conflicto` visible con caso (§5) |
| Mensajes duplicados o desordenados del webhook | `wa_message_id` único y bloqueo por conversación con `last_processed_at` (§2) |
| Abuso de la clave de servicio | Un solo archivo, `server-only`, regla de ESLint, funciones SQL para lo crítico (§3) |
| Datos personales en logs | Logs solo con ids y resultados; prueba que revisa que los errores no incluyan teléfono, texto ni DUI |
| El bot interrumpe a la secretaria | Turno de la §7 con pruebas |
| Meta tarda o rechaza plantillas | Enviarlas ya (D7); la bandeja funciona dentro de 24 h sin plantillas |
| La clave privada de Google se filtra | Solo en `.env.local` y en el host; rotación documentada; permiso de la cuenta solo sobre ese calendario |
| Límites del número de pruebas (pocos destinatarios, token de 24 h) | Solo para desarrollo; el usuario del sistema se crea antes de la Fase 3 |
| Vercel Hobby no es comercial | Nada de esta fase se despliega con pacientes; el hosting de pago se decide antes del piloto ([[0002-runtime-del-backend]]) |
| iCloud desaloja el repo y el disco está al 95 % | P8 |
| Capacidad por franja sin respuesta del doctor | `slot_capacity` es configurable por regla; cambiarla es un `update`, sin código |

---

Esperando aprobación de la Parte B.

## Conexiones

- [[fase-1-agendar]]
- [[02-fase-1-agendar]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[supabase-schema]]
- [[panel]]
- [[0015-coexistencia-bot-y-celular]]
- [[0002-runtime-del-backend]]
- [[0003-calendar-fuente-de-verdad]]
