---
title: Integración con WhatsApp (Meta Cloud API)
status: en-curso
scope: src/lib/whatsapp/, src/modules/conversation/, src/app/api/whatsapp/
last_updated: 2026-12-30
verified_commit: n/a
---

# Integración con WhatsApp (Meta Cloud API)

El bot usa la API de WhatsApp Cloud de Meta directamente, sin intermediario ([[0005-whatsapp-cloud-api-directo]]). Recibe mensajes por un webhook, responde con botones y listas (bot determinista, [[0004-bot-determinista-sin-ia]]) y envía recordatorios con plantillas aprobadas por Meta.

---

## Implementado en la Fase 1 (2026-12-21)

Probado con pruebas unitarias y contra Supabase local; todavía sin conexión a Meta ([[runbook-activar-bot]]).

- `src/lib/whatsapp/`: firma `X-Hub-Signature-256` en tiempo constante (`firma.ts`), lectura del webhook (`entrada.ts`), mensajes de texto, botones y listas con los límites de Meta (`salida.ts`) y envío (`cliente.ts`). Los errores de Meta no repiten el contenido del mensaje.
- `src/app/api/whatsapp/webhook/route.ts`: `GET` de verificación y `POST` firmado; responde 200 y procesa con `after()`. Sin variables responde 404.
- `src/modules/conversation/bot/maquina.ts`: máquina de estados pura ([[fase-1-auditoria]] §3). Textos en `src/config/content/bot.ts`.
- `src/modules/conversation/procesar.ts`: registra el mensaje (idempotente), aplica las barreras `BOT_ENABLED` y `WHATSAPP_TEST_NUMBERS`, respeta la pausa de la secretaria, corre la máquina, guarda el estado y envía.
- El texto de los pasos de fecha de nacimiento y DUI no se guarda en `messages.body`; el DUI se cifra al recibirlo y nunca entra a `conversations.context`.
- Bandeja: [[panel]] § `/panel/conversaciones`.
- Fase 2 (2026-12-28): envío de plantillas, botones de los recordatorios ([[reminders]]) y aviso a la secretaria (`casos.ts`) a los teléfonos de `staff_users` con rol `secretaria`. Falta que Meta apruebe las plantillas; hasta entonces el caso aparece en el panel.
- Ecos del celular (2026-12-30, `ecos.ts`): lo que la secretaria escribe en la app de WhatsApp Business (`smb_message_echoes`) queda en el historial y pausa el bot ([[0018-turno-entre-bot-y-celular]]). Falta Embedded Signup, que necesita la app de Meta aprobada.

## Estado de la cuenta (2026-10-20)

| Pieza | Estado |
|---|---|
| Portafolio de negocio de Meta | Creado el 2026-10-20 con la cuenta del doctor, nombre "Clínica de Reumatología Dr. Dennis Flores" |
| Información del negocio | Formulario abierto; Meta exige una URL de sitio web válida para guardar. Ver [[runbook-meta-whatsapp-setup]] |
| Alí como administrador del portafolio | Pendiente |
| App de desarrollador con producto WhatsApp | Pendiente |
| Verificación de Meta Business | Pendiente (toma días) |
| Método de pago | Pendiente |
| Número del consultorio | Línea del consultorio, no el número personal del doctor. En la app WhatsApp Business desde octubre de 2026 y en uso diario. **No registrado en la API.** Meta: coexistencia, con el número en la app del celular y en la Cloud API, por Embedded Signup como Tech Provider ([[0015-coexistencia-bot-y-celular]]). Respaldo: solo Cloud API con la bandeja del panel ([[0011-numero-whatsapp-coexistencia]], opción C) |
| Plantillas | Pendientes (nombres propuestos abajo) |
| Webhook | Pendiente; se configura cuando exista un backend desplegado |

## Responsabilidades

- Verificar y recibir el webhook, descartar duplicados, entregar el mensaje a `conversation`.
- Enviar mensajes libres (dentro de la ventana de 24 h) y plantillas (fuera de ella).
- Registrar cada mensaje entrante y saliente, sin contenido clínico.

## Fronteras

- Solo `src/lib/whatsapp/` habla con la API de Meta. Los módulos la usan a través de esa capa.
- El token del usuario del sistema vive solo en variables de entorno ([[INDEX]] § Variables de entorno).
- Nada clínico en los mensajes ([[0009-datos-sensibles]]).

## Datos

- Tablas: `conversations`, `messages`, `handoff_requests` ([[supabase-schema]]).
- Variables: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`.

## Interfaz

- `GET /api/whatsapp/webhook`: verificación inicial. Compara `hub.verify_token` con `WHATSAPP_VERIFY_TOKEN` y devuelve `hub.challenge`. <!-- verify: nombres exactos de los parámetros contra la documentación vigente de Meta -->
- `POST /api/whatsapp/webhook`: eventos. Valida la firma `X-Hub-Signature-256` (HMAC SHA-256 del cuerpo sin modificar con `WHATSAPP_APP_SECRET`) antes de procesar. <!-- verify: encabezado y algoritmo contra la documentación vigente -->
- Responder 200 rápido y procesar sin bloquear la respuesta.

## Plantillas

Categoría de utilidad, idioma `es`. **Todavía no se envían a Meta:** lo aprueba Alí. El texto aprobado debe coincidir con `src/config/content/recordatorios.ts`, y los botones deben ir en este orden, como respuestas rápidas.

| Nombre | Texto | Botones |
|---|---|---|
| `recordatorio_2_dias` | Recordatorio: {{1}} tiene cita en el consultorio el {{2}}. Por favor confirma si asistirá. | Confirmar / Reprogramar / Cancelar |
| `recordatorio_dia_cita` | Te esperamos: la cita de {{1}} es el {{2}}. Si no podrá asistir, avísanos con el botón. | Confirmar / Cancelar |
| `aviso_caso_pendiente` | Hay un caso pendiente en el panel: {{1}}. Entra al panel para atenderlo. | Ninguno |

Ejemplos para Meta: {{1}} "Paciente de Prueba" y {{2}} "lunes 4 de enero a la 1:00 p.m."; en el aviso, {{1}} "El paciente pidió hablar con la clínica". `confirmacion_cita` no hace falta: el bot confirma dentro de la ventana de 24 horas.

Reglas: sin información clínica, sin nombre de la especialidad del paciente ni diagnósticos; solo fecha, hora, lugar y nombre del paciente.

## Flujos

1. **Agendar:** saludo → consentimiento (si es nuevo) → tipo de cita → fecha (solo dentro de los próximos 14 días) → hora → confirmación.
2. **Consultar mi cita:** muestra la próxima cita del paciente.
3. **Reprogramar o cancelar:** con botones, hasta 24 horas antes de la cita. Pasado ese límite el bot explica que debe llamar al consultorio y crea un caso pendiente ([[respuestas-doctor-cuestionario]]).
4. **Hablar con la clínica:** crea un `handoff_request`, lo muestra en el panel y avisa a la secretaria con una plantilla de WhatsApp a su número. La secretaria responde al paciente desde el mismo número del consultorio ([[0011-numero-whatsapp-coexistencia]]).
5. **Recordatorios:** ver [[reminders]].

## Errores y casos borde

- Fuera de la ventana de 24 h solo se pueden enviar plantillas aprobadas.
- Mensaje duplicado: se descarta por `wa_message_id`.
- La secretaria contesta desde el celular o el panel: el bot calla hasta 24 horas después de su última respuesta, o mientras haya un caso abierto.
- Si el bot no entiende dos veces seguidas, crea un caso pendiente.
- Si Meta rechaza una plantilla, el recordatorio de WhatsApp pasa a `fallido` y el de correo sigue ([[reminders]]).

## Pruebas

- Con el número de pruebas de Meta y teléfonos de Alí. Nunca con pacientes reales antes del piloto.
- Pruebas automáticas con la firma del webhook simulada y datos ficticios.

## Notas

- **MCP de Meta para WhatsApp Business** (desde 2026-11-25). Está registrado en `.mcp.json` como `whatsapp-business` (`https://mcp.facebook.com/whatsapp_business_tools`). Cada persona inicia sesión con OAuth de Facebook desde `/mcp`; el repositorio no guarda ningún token. Los permisos que pide incluyen `business_management`, `whatsapp_business_management` y `whatsapp_business_messaging`.
  - Desde Claude Code se usa solo para leer y para editar la información del negocio y el perfil.
  - Sin aprobación explícita de Alí en ese momento (`AGENTS.md`, regla 8; [[0011-numero-whatsapp-coexistencia]]), no se usa para:
    - enviar mensajes;
    - registrar o migrar números;
    - crear o enviar plantillas.
- **MCP de herramientas de desarrollo de Meta** (desde 2026-11-25). Registrado en `.mcp.json` como `meta-devtools` (`https://mcp.facebook.com/devtools`), con OAuth por persona. Sirve para crear la app de Meta, conectarla al portafolio del doctor, configurar el caso de uso de WhatsApp y revisar App Review. Sus permisos (`developer_tools_mcp_app_read`, `developer_tools_mcp_app_management`, `business_management`) no incluyen mensajería. Cada cambio se muestra a Alí antes de ejecutarlo.
- Costos por mensaje: verificar la tarifa vigente de Meta antes de cotizar al doctor.
- Datos del modo coexistencia (número usado a la vez en la app de WhatsApp Business y en la API): un proveedor lo lista como no disponible solo en Nigeria y Sudáfrica, sin confirmar El Salvador; requiere la app Business 2.24.17 o más reciente; la voz no está disponible en esos números; Meta desconecta el número tras unos 14 días sin abrir la app. Fuente de un proveedor, no de Meta: <https://app.wassenger.com/help/coexistence>. <!-- verify: confirmar en la documentación de Meta y en el alta real del número -->
- El MCP "WhatsApp Business Tools" de Meta está en beta y sirve para configurar la cuenta (números, plantillas, webhooks), no para correr el bot. Se autentica por OAuth y hay que repetir el inicio de sesión al reiniciar el cliente.

## Conexiones

- [[INDEX]]
- [[modules-overview]]
- [[supabase-schema]]
- [[reminders]]
- [[security-and-privacy]]
- [[environments-and-accounts]]
- [[runbook-meta-whatsapp-setup]]
- [[runbook-rotar-token]]
- [[0004-bot-determinista-sin-ia]]
- [[0005-whatsapp-cloud-api-directo]]
- [[0011-numero-whatsapp-coexistencia]]
- [[0015-coexistencia-bot-y-celular]]
- [[0018-turno-entre-bot-y-celular]]
