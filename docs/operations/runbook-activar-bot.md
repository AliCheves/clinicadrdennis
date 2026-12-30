---
title: Runbook — Activar el bot (Fase 1)
status: implementado
scope: pasos de cuentas y despliegue para encender el bot de la Fase 1
last_updated: 2026-12-30
---

# Runbook — Activar el bot (Fase 1)

El código de la Fase 1 está listo y probado contra Supabase local. Para que el bot conteste en WhatsApp hacen falta pasos en cuentas a nombre del doctor ([[environments-and-accounts]]). Ninguno se hace desde Claude Code sin el sí de Alí en ese momento (`AGENTS.md`, regla 8). Ningún valor secreto se escribe en este repositorio.

## 0. Dominio propio

Meta no acepta `clinicadrdennis.vercel.app` para verificar el negocio: es un dominio compartido (rechazado el 2026-12-28). El dominio del consultorio es `drdennisflores.com`.

1. ~~Comprar el dominio.~~ Hecho el 2026-12-28 en Porkbun.
2. ~~Conectarlo a Vercel.~~ Hecho el 2026-12-28 ([[runbook-desplegar-landing]] § Dominio).
3. ~~Variable `NEXT_PUBLIC_SITE_URL=https://drdennisflores.com`.~~ Puesta el 2026-12-28 en producción; vale desde el siguiente despliegue: el enlace de privacidad del bot y los avisos de Calendar salen de ahí.
4. ~~Publicar en la landing el nombre legal y la dirección.~~ Hecho el 2026-12-28. Alí decidió no mostrar el teléfono del consultorio. <!-- verify: qué datos del sitio compara Meta -->
5. En Meta, poner `https://drdennisflores.com` como sitio web y repetir la verificación.
6. En Resend, verificar el mismo dominio y usarlo en `RESEND_FROM_EMAIL`. Si Resend pide un SPF en la raíz, unirlo al que ya existe en Porkbun: un nombre solo puede tener un registro SPF.

## 1. Google Calendar (cuenta del doctor)

1. En la cuenta Gmail del doctor, crear un calendario aparte para las citas, por ejemplo "Citas consultorio", y compartirlo con edición con la secretaria y con Alí ([[fase-1-auditoria]], decisión 7). Si se usa el calendario principal, sus eventos personales aparecerían como citas sin vincular.
2. Desde ahora, la secretaria agenda a mano en ese calendario con el título `Nombre · Teléfono · Tipo` ([[google-calendar-sync]]).
3. Crear un proyecto de Google Cloud a nombre del doctor, activar la API de Google Calendar y crear un cliente OAuth (aplicación web). Pantalla de consentimiento en modo producción, con el permiso de Calendar.
4. Obtener un refresh token con la cuenta del doctor y guardarlo en el gestor de contraseñas.
5. Variables del host: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` y `GOOGLE_CALENDAR_ID` (el id del calendario de citas, en su configuración).

## 2. Supabase en la nube (cuenta del doctor)

1. Crear el proyecto y elegir región ([[security-and-privacy]] § Retención y respaldos).
2. Aplicar las migraciones con `supabase db push`. La base está vacía: no hay datos de demostración en las migraciones.
3. Variables del host: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PII_ENCRYPTION_KEY` y `PII_HASH_KEY` (32 bytes en base64, distintas, guardadas también en el gestor: sin ellas los DUI no se recuperan).
4. Crear las cuentas del doctor y la secretaria en Supabase Auth y sus filas en `staff_users`.
5. Autenticación en dos pasos ([[panel]]): en Supabase, Authentication, confirmar que TOTP está activo. Entregar cada cuenta en persona y configurar el código en ese momento.
6. Si alguien pierde el teléfono: Alí confirma quién es, borra su factor en Supabase (usuario, factores MFA) y la persona lo configura de nuevo al entrar.

## 3. Hosting

Vercel Hobby no permite uso comercial ([[0002-runtime-del-backend]]). Para pruebas con los teléfonos de Alí alcanza; antes del piloto hay que pasar a un plan de pago u otro host. Variables adicionales: `CRON_SECRET` (aleatorio), `NEXT_PUBLIC_SITE_URL` y, si se quiere fijar, `WHATSAPP_GRAPH_VERSION`.

## 4. Cron con `pg_cron` y `pg_net`

En el SQL de Supabase (nube), con el secreto guardado en Vault y no escrito en el SQL:

- Cada 5 minutos: `GET <sitio>/api/cron/sincronizar-calendario` con `Authorization: Bearer <CRON_SECRET>`.
- Cada 12 horas: `GET <sitio>/api/cron/renovar-canal-calendario` con el mismo encabezado. Abre el canal de avisos push de Calendar y lo renueva antes de que venza.
- Cada 5 minutos: `GET <sitio>/api/cron/recordatorios` con el mismo encabezado.

Las tres tareas se crearon el 2026-12-30 con este SQL. Leen el secreto `cron_secret` de Vault, que debe ser igual a `CRON_SECRET` en el host; si no existe, no llaman a nada. Al rotar la clave se cambia en los dos lados.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(j.nombre, j.horario, format($f$select net.http_get(url := %L, headers := jsonb_build_object('Authorization', 'Bearer ' || decrypted_secret), timeout_milliseconds := 60000) from vault.decrypted_secrets where name = 'cron_secret'$f$, 'https://drdennisflores.com/api/cron/' || j.nombre))
from (values ('sincronizar-calendario', '*/5 * * * *'), ('renovar-canal-calendario', '0 */12 * * *'), ('recordatorios', '*/5 * * * *')) as j(nombre, horario);
```

Respuestas: `select status_code, content, created from net._http_response order by created desc limit 10;`

## 5. WhatsApp (Meta, cuenta del doctor)

1. Para probar: usar el **número de pruebas** de la app de Meta, no el del consultorio.
2. Generar el secreto de la app y un token de usuario del sistema; guardarlos en el gestor.
3. Variables del host: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (aleatorio).
4. Configurar el webhook en la app: URL `<sitio>/api/whatsapp/webhook`, el mismo `WHATSAPP_VERIFY_TOKEN`, suscrito a `messages`.
5. Barreras: `BOT_ENABLED=1` solo cuando se quiera que conteste, y `WHATSAPP_TEST_NUMBERS` con los teléfonos de Alí separados por comas. Con la lista llena, el bot ignora a cualquier otro número.
6. Para el número real: verificación del negocio y coexistencia ([[0015-coexistencia-bot-y-celular]]). Es otro paso, con el sí de Alí. Al conectarlo, suscribir el webhook también a `smb_message_echoes` y `account_update`, y apagar los mensajes automáticos de bienvenida y ausencia de la app: podrían pausar el bot ([[0018-turno-entre-bot-y-celular]]).

## 6. Recordatorios (Fase 2)

1. Enviar a aprobación las tres plantillas de [[whatsapp-integration]] § Plantillas, con el sí de Alí.
2. Correo: cuenta de Resend del doctor y un dominio verificado. Variables `RESEND_API_KEY` y `RESEND_FROM_EMAIL`. Sin ellas solo sale WhatsApp.
3. Anotar el teléfono de la secretaria en su fila de `staff_users` para que reciba el aviso de casos. Mientras `WHATSAPP_TEST_NUMBERS` tenga valor, ese teléfono debe estar en la lista.
4. `RECORDATORIOS_ENABLED=1` solo con las plantillas aprobadas: si no, cada envío queda `fallido` y abre un caso.
5. Prueba: una cita ficticia con el teléfono de Alí, dentro de los próximos dos días. Tocar Confirmar y ver la cita `confirmada` en el panel.

## Comprobación

- `GET /api/whatsapp/webhook` sin variables responde 404; con variables, Meta verifica el webhook.
- Escribir "hola" desde un teléfono de la lista: el bot responde con el menú.
- Agendar una cita de prueba: aparece en el calendario de citas con el título `Nombre · Teléfono · Tipo` y en `/panel/agenda`.
- Crear un evento a mano con ese formato: aparece en el panel en menos de 5 minutos.

## Conexiones

- [[fase-1-agendar]]
- [[fase-1-auditoria]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[environments-and-accounts]]
- [[runbook-meta-whatsapp-setup]]
- [[runbook-rotar-token]]
