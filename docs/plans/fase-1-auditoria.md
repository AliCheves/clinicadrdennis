---
title: Fase 1 — Auditoría (solo lectura)
status: implementado
scope: webhook de WhatsApp, bot, disponibilidad y reserva, sincronización con Google Calendar, bandeja
last_updated: 2026-12-21
verified_commit: 0024549
---

# Fase 1 — Auditoría (solo lectura)

Auditoría de la Fase 1 contra el plan [[fase-1-agendar]] y el código de `main` @ `0024549` (Fase 0.5 fusionada). Es un registro histórico: no se vuelve a editar.

Leídos: `AGENTS.md`, `CLAUDE.md`, [[INDEX]], [[CONVENTIONS]], [[modules-overview]], [[supabase-schema]], [[security-and-privacy]], [[whatsapp-integration]], [[google-calendar-sync]], [[reminders]], [[panel]], los ADR 0001 a 0016 y [[respuestas-doctor-cuestionario]] con la reunión del 2026-11-26.

**Aprobación.** El 2026-12-21 Alí pidió que se revise todo, se fusione lo que cuadre y se le traigan solo las decisiones cruciales. Esta auditoría se implementa con esa delegación. Lo que necesita la cuenta del doctor, dinero o pacientes reales queda fuera y se le pregunta aparte (§10).

---

## 1. Lo que ya existe

| Pieza | Estado en `main` |
|---|---|
| Esquema y RLS | 12 tablas, `conversations.state` y `context` listos para la máquina de estados, `messages.wa_message_id UNIQUE` para idempotencia |
| `agenda` | Fechas en hora local, semana, franjas desde `availability_rules`, lectura de citas |
| `conversation` | Lectura de casos y conversaciones, asignar y cambiar estado de un caso |
| `patients` | Búsqueda, ficha, DUI revelado con auditoría |
| `src/lib/whatsapp`, `src/lib/google`, `src/lib/email`, `src/app/api` | Carpetas vacías |
| Meta | App de WhatsApp creada (PR #4). Número del consultorio **no** registrado en la API. Verificación del negocio pendiente |
| Google | Calendar en una cuenta Gmail del doctor. Sin credenciales OAuth |

## 2. Webhook de WhatsApp

- `GET /api/whatsapp/webhook`: si `hub.mode = subscribe` y `hub.verify_token` coincide con `WHATSAPP_VERIFY_TOKEN`, responde `hub.challenge` en texto plano; si no, 403. <!-- verify: nombres de parámetros contra la documentación vigente de Meta -->
- `POST /api/whatsapp/webhook`:
  1. Lee el cuerpo **sin parsear** y valida `X-Hub-Signature-256 = sha256=<HMAC-SHA256(cuerpo, WHATSAPP_APP_SECRET)>` con comparación de tiempo constante. Firma inválida → 401 sin procesar.
  2. Responde 200 de inmediato y procesa con `after()` de Next.js, que en Vercel mantiene viva la función hasta terminar.
  3. Por cada mensaje entrante: inserta en `messages` con `wa_message_id`. Si choca con el `UNIQUE`, es un reintento de Meta y se descarta.
  4. Los avisos de estado (`statuses`) solo actualizan `messages.delivery_status`.
- Sin Supabase o sin variables de WhatsApp, el endpoint responde 404 (mismo criterio que D5 de la Fase 0.5).

## 3. Máquina de estados del bot

Función pura `avanzar(estado, contexto, entrada, datos) → { estado, contexto, salidas, efectos }`. No toca la red ni la base: recibe lo que necesita (paciente, próximas citas, horas libres) y devuelve mensajes para enviar y efectos para aplicar (crear paciente, reservar, cancelar, abrir caso). Así se prueba entera con Vitest.

```
inicio ─► menu ──"Agendar"──► [elegir_paciente] ─► [consentimiento ─► registro_nombre ─► registro_nacimiento ─► registro_dui ─► registro_correo]
                                                 └► elegir_tipo ─► elegir_dia ─► elegir_hora ─► confirmar ─► menu
         menu ──"Mi cita"───► mi_cita ──► [cancelar_confirmar | reprogramar → elegir_dia …]
         menu ──"Hablar con la clínica"──► con_persona (bot en pausa hasta que la secretaria la devuelva)
```

Reglas:

- **Botones** (máx. 3, título ≤ 20 caracteres) y **listas** (máx. 10 filas, título ≤ 24). Días: los próximos días con horas libres dentro de 14 días, hasta 10. Horas: las del día elegido, hasta 10. <!-- verify: límites de mensajes interactivos en la documentación de Meta -->
- **Varios pacientes por teléfono** ([[supabase-schema]]: el teléfono no es único). Si el número tiene más de un paciente, el bot pregunta para quién es la cita, con la opción "Otra persona".
- **Paciente nuevo:** consentimiento con el enlace a `/privacidad` y botón "Acepto"; luego nombre, fecha de nacimiento, DUI y correo (opcional, se puede saltar). Lo pidió el doctor.
- **Datos sensibles en el chat:** el texto de los pasos de fecha de nacimiento y DUI **no se guarda** en `messages.body` (se guarda nulo). El DUI se cifra al instante con `patients` y nunca pasa por logs.
- **Reprogramar o cancelar** solo con 24 horas o más de anticipación. Con menos, el bot explica que debe comunicarse con la clínica y abre un caso.
- **No entender dos veces seguidas** abre un caso y pausa el bot en esa conversación.
- **Texto libre** como "hola" o "menú" siempre lleva al menú. El bot no interpreta texto libre más allá de eso ([[0004-bot-determinista-sin-ia]]).
- **Nada clínico** en lo que el bot escribe ([[0009-datos-sensibles]]): solo fecha, hora, tipo de cita y nombre.

## 4. Disponibilidad y reserva

Horas libres de un día = franjas nominales de `availability_rules` (cada `slot_step_min`) − bloqueos de `availability_exceptions` − citas activas en la base − ocupación real de Calendar (`freeBusy`). Una franja se ofrece si **nada** se traslapa con ella (`slot_capacity = 1` para el bot, [[0016-franja-nominal-de-30-minutos]]). Ventana: desde ahora + anticipación mínima (D2) hasta 14 días.

Reserva del bot, en este orden:

1. Función SQL `reservar_cita_bot(...)` (`SECURITY DEFINER`, solo `service_role`): toma `pg_advisory_xact_lock` por la hora de inicio, revisa que no haya cita activa que se traslape e inserta la cita `programada` con `source = 'bot'`. Dos pacientes que eligen la misma hora a la vez: solo uno la obtiene.
2. Se vuelve a consultar `freeBusy` de Calendar para esa hora (por si la secretaria la tomó a mano).
3. Se crea el evento con `extendedProperties.private.appointmentId` y título `Nombre · Teléfono · Tipo`.
4. Se guarda `google_event_id` y `google_etag`.
5. Si el paso 2 o 3 falla, la cita pasa a `cancelada` con motivo operativo y el bot ofrece otra hora.

La secretaria puede sobreagendar a mano; `sync` lo refleja sin rechazarlo ([[0016-franja-nominal-de-30-minutos]]).

## 5. Google Calendar y `sync`

- **Cliente propio con `fetch`** (sin el SDK `googleapis`, que pesa decenas de MB): renovar el token de acceso con `GOOGLE_REFRESH_TOKEN`, `freeBusy`, `events.insert`, `events.patch`, `events.list` con `syncToken` y `events.watch`.
- **Sincronización incremental:** `events.list` con `syncToken`; si Google responde 410, sincronización completa de los próximos 60 días. <!-- verify: comportamiento 410 en la documentación de events.list -->
- **Por cada evento:**
  - Con `appointmentId` propio: actualiza hora, estado y `google_etag` de esa cita (movida o cancelada).
  - Sin `appointmentId` y con `google_event_id` conocido: igual, por `google_event_id`.
  - Nuevo, con hora: se interpreta el título `Nombre · Teléfono · Tipo`. Si el teléfono corresponde a un solo paciente, se vincula. Si no, se crea la cita sin paciente y aparece en "sin vincular".
  - De día completo: se trata como ocupación, no como cita.
- **Avisos push** a `/api/google/notificaciones`, validados por `X-Goog-Channel-Token`, que disparan la sincronización. Respaldo: cron cada 5 minutos. Renovación del canal antes de que venza.
- Solo `agenda` escribe en `appointments`; `sync` le entrega los cambios ([[modules-overview]]).

## 6. Bandeja de la secretaria

`/panel/conversaciones` deja de ser solo lectura:

- Muestra la conversación y si la ventana de 24 horas está abierta (`last_inbound_at`).
- Dentro de la ventana, la secretaria escribe y envía; se guarda con `sent_by`. Fuera de ella, el panel explica que solo se puede escribir con una plantilla aprobada (Fase 2).
- "Devolver al bot" quita la pausa y resuelve el caso abierto.
- Mientras haya un caso abierto o la secretaria haya escrito, el bot no responde en esa conversación.

## 7. Cron y despliegue

- `GET /api/cron/sincronizar-calendario` y `GET /api/cron/renovar-canal-calendario`, con `Authorization: Bearer <CRON_SECRET>`.
- Quién los llama (`pg_cron` + `pg_net` en Supabase) se configura cuando exista el proyecto en la nube: queda en un runbook, no se ejecuta en esta fase.

## 8. Barreras antes del piloto

- `BOT_ENABLED`: si no vale `1`, el webhook registra los mensajes pero el bot no responde.
- `WHATSAPP_TEST_NUMBERS`: si tiene valor, el bot solo responde a esos teléfonos. Hasta el piloto, solo los de Alí (`AGENTS.md`, regla 8).
- Ningún paso de esta fase registra el número real en la API.

## 9. Migración nueva

`20261221000001_fase_1_agendar.sql`:

- `reservar_cita_bot()` con bloqueo asesor (solo `service_role`).
- `messages.kind` acepta `otro` (fotos, audios, ubicaciones que el bot no procesa).
- `conversations.paused_at timestamptz`: cuándo la secretaria tomó la conversación.
- Revocar `UPDATE (dui_encrypted, dui_hash)` de `patients` a `authenticated`: hoy la secretaria no puede leer el DUI pero sí podría sobrescribirlo. Solo el servidor lo escribe.

## 10. Decisiones

Resueltas con la delegación de Alí:

1. **D1 — Anticipación mínima:** el bot ofrece horas desde 2 horas después de ahora, incluido el mismo día. Es una constante en `agenda`.
2. **D2 — Barreras:** `BOT_ENABLED` y `WHATSAPP_TEST_NUMBERS` (§8).
3. **D3 — Sin SDK de Google:** cliente propio con `fetch`.
4. **D4 — Datos sensibles:** fecha de nacimiento y DUI no se guardan en `messages.body`.
5. **D5 — Pausa del bot:** con caso abierto o respuesta de la secretaria, hasta "Devolver al bot".
6. **D6 — Días de completo:** ocupan pero no son citas.

Necesitan al doctor o a Alí (no bloquean el código):

7. **Calendario dedicado.** Recomiendo un calendario aparte, "Citas consultorio", en la cuenta del doctor, compartido con edición a la secretaria y a Alí. Si se usa el calendario principal, sus eventos personales aparecerían como citas sin vincular.
8. **Credenciales de Google:** proyecto de Google Cloud y OAuth a nombre del doctor para obtener `GOOGLE_REFRESH_TOKEN`.
9. **Supabase en la nube y hosting de pago** ([[0002-runtime-del-backend]]: Vercel Hobby no permite uso comercial). Antes de pacientes reales.
10. **Meta:** verificación del negocio, número de pruebas para el webhook y, después, coexistencia ([[0015-coexistencia-bot-y-celular]]).

## 11. Riesgos

| Riesgo | Mitigación |
|---|---|
| El bot contesta a pacientes reales antes del piloto | `BOT_ENABLED` y `WHATSAPP_TEST_NUMBERS`; el número real no está en la API |
| Doble reserva bot contra bot | `reservar_cita_bot()` con bloqueo asesor |
| Doble reserva bot contra secretaria | Segunda consulta a `freeBusy` justo antes de crear el evento; si aun así coinciden, es una sobreagenda válida ([[0016-franja-nominal-de-30-minutos]]) |
| DUI en el historial del chat | No se guarda el texto de ese paso; cifrado inmediato |
| Webhook falsificado | Firma HMAC obligatoria; sin firma válida no se procesa nada |
| Google caído | El bot dice que no puede agendar ahora y ofrece hablar con la clínica |
| Eventos personales en el calendario | Calendario dedicado (decisión 7) |

## Conexiones

- [[fase-1-agendar]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[modules-overview]]
- [[supabase-schema]]
- [[security-and-privacy]]
- [[panel]]
- [[0003-calendar-fuente-de-verdad]]
- [[0004-bot-determinista-sin-ia]]
- [[0011-numero-whatsapp-coexistencia]]
- [[0015-coexistencia-bot-y-celular]]
- [[0016-franja-nominal-de-30-minutos]]
