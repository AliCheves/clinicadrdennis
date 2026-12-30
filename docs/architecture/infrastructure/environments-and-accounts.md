---
title: Entornos y registro de cuentas
status: en-curso
scope: cuentas y servicios externos del proyecto
last_updated: 2026-12-30
verified_commit: n/a
---

# Entornos y registro de cuentas

Registro de cada cuenta o servicio, de quién es y en qué estado está. Las cuentas quedan a nombre del doctor ([[respuestas-doctor-cuestionario]]). Aquí nunca van contraseñas, tokens ni claves: solo qué existe, quién administra y dónde vive el secreto.

---

## Cuentas y servicios

| Servicio | Titular | Administradores | Estado | Dónde vive el secreto | Notas |
|---|---|---|---|---|---|
| Portafolio de negocio de Meta | Dr. Dennis René Flores | Doctor; Alí pendiente | Creado 2026-10-20. Business ID 1671046891334842. Perfil completo (nombre legal, dirección y sitio web) desde 2026-11-25; sin verificar | Cuenta de Facebook del doctor | En Meta figura "Clinica de Reumatologia Dr. Dennis Flores", sin tildes. Falta alinear el nombre legal con los documentos |
| App de Meta (WhatsApp) | Portafolio del doctor | Alí | Creada 2026-11-25: "Citas Consultorio Dr Flores", App ID 1517454403604135, modo desarrollo, caso de uso WhatsApp Business Messaging, conectada al portafolio | `WHATSAPP_APP_SECRET` en el host (todavía no se ha generado ni copiado) | Creada con el MCP `meta-devtools`. Correo de contacto: el de Alí. Tiene el número de pruebas gratuito de Meta; faltan webhook y usuario del sistema |
| Cuenta de WhatsApp Business | Portafolio del doctor | — | Pendiente | — | Ver [[whatsapp-integration]] |
| Número del consultorio | Doctor | — | Línea del consultorio (no personal). En la app WhatsApp Business desde octubre de 2026; no registrado en la API | SIM del consultorio | Meta: coexistencia (app del celular y Cloud API) cuando la app sea Tech Provider; respaldo: solo Cloud API con la bandeja del panel ([[0015-coexistencia-bot-y-celular]]) |
| Usuario del sistema de Meta | Portafolio del doctor | Alí | Pendiente | Gestor de contraseñas y `WHATSAPP_ACCESS_TOKEN` en el host | Rotación: [[runbook-rotar-token]] |
| Google (calendario) | Doctor | Doctor; secretaria y Alí con edición | Cuenta Gmail del doctor (confirmada el 2026-11-26). Calendario "Citas consultorio" y proyecto de Google Cloud del mismo nombre creados el 2026-12-30, con cliente OAuth en modo producción sin verificar | `GOOGLE_CLIENT_SECRET` y `GOOGLE_REFRESH_TOKEN` en el host | Falta compartir el calendario con la secretaria y Alí. No se borra nada en los calendarios del doctor (Alí, 2026-12-30). Pasos en [[runbook-activar-bot]] |
| Supabase | Organización del consultorio, bajo la cuenta de Alí; traspaso al doctor por definir | Alí | Creado el 2026-12-30: proyecto `citas-consultorio`, us-east-1, plan gratuito. Registro público apagado. Sin usuarios | Variables del host, Vault (`cron_secret`) y gestor | El plan gratuito se pausa tras una semana sin uso y no tiene respaldos: pasar a Pro antes de atender pacientes reales |
| Hosting de la aplicación | Alí (temporal); doctor al pasar a un plan de pago | Alí | Activo desde 2026-11-25: proyecto Vercel `clinicadrdennis` en el equipo personal de Alí (plan Hobby), conectado a `AliCheves/clinicadrdennis`, rama `main`, Node 24.x. URL: `https://drdennisflores.com` desde 2026-12-28; `https://clinicadrdennis.vercel.app` sigue funcionando ([[runbook-desplegar-landing]]) | Variables del host (`NEXT_PUBLIC_SITE_URL` en producción) | **Hobby es solo para uso no comercial**: Meta rechazó la URL `*.vercel.app` para verificar el negocio (2026-12-28). Antes de atender pacientes reales hay que pasar a Pro u otro host. El código no depende de Vercel. Ver [[0002-runtime-del-backend]] |
| Resend (correo) | Alí, por ahora (su decisión del 2026-12-30) | Alí | `drdennisflores.com` verificado el 2026-12-30, solo envío | `RESEND_API_KEY` en el host | Remitente: `citas@drdennisflores.com`. Los registros DNS están en Porkbun; el SPF de la raíz no se tocó |
| Dominio del consultorio | Doctor (por confirmar en el registro) | Alí | `drdennisflores.com`, comprado el 2026-12-28 en Porkbun, vence el 2027-12-28. Conectado a Vercel; DNS en Porkbun | Registrador | Sirve para la landing, el correo y la verificación de Meta |
| GitHub (repositorio) | Alí | Alí | Creado: `AliCheves/clinicadrdennis`, primer commit el 2026-10-20 | — | Cuenta de Alí; traspaso al doctor por definir. CI con GitHub Actions en cada PR, sin secretos |
| Sentry (errores) | Doctor | Alí | Pendiente | `SENTRY_DSN` | Opcional |

## Entornos

| Entorno | Para qué | Base de datos | WhatsApp |
|---|---|---|---|
| Local | Desarrollo y pruebas | Supabase local (Docker), puertos 554xx ([[testing-local-supabase]]) | Simulado o número de pruebas de Meta |
| CI (GitHub Actions) | Lint, tipos, pruebas y build en cada PR | Ninguna en Fase 0 | Ninguno |
| Producción | Consultorio | Supabase en la nube | Número real, solo tras aprobación de Alí |

No hay entorno de pruebas intermedio por ahora; si se necesita, se documenta aquí.

## Notas

- Un segundo administrador con acceso a cada servicio reduce el riesgo de depender de una sola persona.
- Toda cuenta nueva se anota aquí el mismo día.

## Conexiones

- [[INDEX]]
- [[security-and-privacy]]
- [[whatsapp-integration]]
- [[google-calendar-sync]]
- [[runbook-rotar-token]]
- [[runbook-desplegar-landing]]
- [[testing-local-supabase]]
