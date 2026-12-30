---
title: Runbook — Alta de WhatsApp Business en Meta
status: en-curso
scope: portafolio de Meta, app, número, plantillas, webhook
last_updated: 2026-12-30
---

# Runbook — Alta de WhatsApp Business en Meta

Pasos para dejar la cuenta lista, en el orden que evita cerrar puertas. El número real no se registra en la API a mano: se conecta por coexistencia (§ Número real). Las cuentas quedan a nombre del doctor ([[environments-and-accounts]]).

## Antes de salir

- [ ] Teléfono con el WhatsApp del consultorio y su SIM (llegan códigos de verificación).
- [ ] Tarjeta de pago a nombre del doctor o su autorización.
- [ ] Datos legales del consultorio y documentos para la verificación de Meta Business.
- [ ] Laptop con acceso a la cuenta de Meta de Alí.

## Antes de tocar el número

- [x] Confirmar con el doctor si el número es su número personal o una línea del consultorio. **2026-11-25**: es una línea del consultorio, no el número personal ([[0011-numero-whatsapp-coexistencia]]).
- [ ] Respaldar los chats del WhatsApp actual.
- [ ] Pasar el número a WhatsApp Business (instalar la app, verificar el mismo número y aceptar la migración).
- [ ] Doctor crea el portafolio de negocio de Meta con su Facebook. **Hecho el 2026-10-20**: "Clínica de Reumatología Dr. Dennis Flores".
- [ ] Meta exige una URL de sitio web válida para guardar la información del negocio. Usar una página social del consultorio si existe, o la landing de [[fase-0-cimientos]] cuando esté publicada. La landing ya está construida; el despliegue sigue [[runbook-desplegar-landing]], y la política de privacidad queda en `/privacidad`.
- [ ] Alinear el nombre legal con los documentos: letra por letra. Hoy el formulario dice "Clinica Dr Dennis Flores" sin tilde y el portafolio "Clínica de Reumatología Dr. Dennis Flores".
- [ ] Agregar a Alí como administrador del portafolio.
- [x] Crear la app en developers.facebook.com con el producto WhatsApp, enlazada al portafolio, con Alí como administrador de la app. **Hecho el 2026-11-25**: "Citas Consultorio Dr Flores", App ID 1517454403604135, con WhatsApp Business Messaging, conectada al portafolio.
- [ ] Aceptar los términos de la API de WhatsApp Business Cloud (lo hace un administrador del negocio).

## Con el número de pruebas de Meta

- [ ] Enviar una plantilla de prueba al teléfono de Alí.
- [ ] Anotar el identificador del número y el de la cuenta de WhatsApp Business en [[environments-and-accounts]].
- [ ] Definir el token de verificación del webhook. La dirección real llega con el backend.

## Trámites que toman días

- [ ] Iniciar la verificación de Meta Business con los documentos del doctor. Requiere dominio propio: [[runbook-activar-bot]] § 0.
- [ ] Agregar el método de pago.
- [ ] Crear un usuario del sistema y generar su token permanente. Guardarlo en un gestor de contraseñas, nunca en el chat ni en el repositorio.
- [ ] Redactar y enviar a aprobación las plantillas de [[whatsapp-integration]], incluida la de aviso a la secretaria.

## Número real: bot y celular a la vez

El camino es la coexistencia ([[0015-coexistencia-bot-y-celular]], aceptada el 2026-12-01). **No agregar ni registrar el número a mano en la Cloud API**: eso lo saca de la app del celular. Ese camino es solo el respaldo ([[0011-numero-whatsapp-coexistencia]], opción C) y necesita la autorización explícita de Alí.

Requisitos según la documentación de Meta consultada el 2026-12-30:

- La app que conecta el número debe ser de un Tech Provider o de un socio, y usar Embedded Signup con registro de sesión. Webhook suscrito además a `account_update`, `history`, `smb_app_state_sync` y `smb_message_echoes`.
- Tech Provider: negocio verificado y después App Review con acceso avanzado a `whatsapp_business_messaging` y `whatsapp_business_management`. Un video por permiso: un mensaje enviado y recibido, y una plantilla creada. Meta indica unas 24 horas de revisión en promedio.
- App WhatsApp Business 2.24.17 o superior; el número no puede estar en una página de Facebook ni en un portafolio.
- "WhatsApp Business app login" es otra vía, en beta: exige que Meta autorice la configuración a través de un representante. No contar con ella.
- <!-- verify: ninguna página de Meta dice si un Tech Provider puede conectar su propio número --> Si Meta no lo permite: un proveedor con coexistencia (costo mensual, decisión de Alí) o la opción C.

Pasos:

- [ ] Ahora: ícono, categoría y `https://drdennisflores.com/privacidad` en la configuración de la app.
- [ ] Ahora: número de pruebas, y grabar con él los dos videos.
- [ ] Ahora: actualizar la app WhatsApp Business del celular.
- [ ] Con el negocio verificado: enviar App Review, con el sí de Alí.
- [ ] Con App Review aprobado: página de Embedded Signup y conexión del número, con la autorización explícita de Alí. Fuera del horario de consulta y con respaldo de los chats.

## Google

- [ ] Anotar con qué cuenta de Gmail está el calendario y quién es el dueño.
- [ ] Pedir que lo compartan con edición con la secretaria y con Alí.

## Qué pasó el 2026-10-20

Ver [[2026-10-20-sesion-clinica]].

## Conexiones

- [[whatsapp-integration]]
- [[environments-and-accounts]]
- [[0011-numero-whatsapp-coexistencia]]
- [[0015-coexistencia-bot-y-celular]]
- [[runbook-rotar-token]]
- [[fase-0-cimientos]]
- [[runbook-desplegar-landing]]
