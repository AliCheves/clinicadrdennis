---
title: ADR-0015 — Bot y celular en el mismo número (coexistencia)
status: aceptado
fecha: 2026-12-01
last_updated: 2026-12-01
---

# ADR-0015 — Bot y celular en el mismo número (coexistencia)

**Estado:** Aceptado el 2026-12-01 por Alí. Reemplaza en parte a [[0011-numero-whatsapp-coexistencia]]: su opción C queda como respaldo.

## Contexto

En la demostración del 2026-11-26 el doctor pidió usar el número de forma **dual**: que responda el bot y que la secretaria también pueda contestar a mano, si es posible desde más de un dispositivo. Si no se puede, conseguiría otro teléfono ([[respuestas-doctor-cuestionario]] § Reunión del 2026-11-26).

ADR-0011 eligió la opción C: el número pasa solo a la Cloud API y la secretaria responde desde una bandeja en el panel. Con la opción C el bot y la respuesta manual ya conviven en el mismo número, pero no desde la app de WhatsApp del celular.

Documentación de Meta consultada el 2026-12-01 ("Onboard WhatsApp Business app users" y "Become a Tech Provider"):

- **Coexistencia:** el número sigue en la app WhatsApp Business y además se conecta a la Cloud API. Los chats 1:1 se reflejan en ambos lados y se pueden sincronizar los últimos 6 meses.
- **Dispositivos:** hasta 4 dispositivos vinculados (WhatsApp Web, Mac, iPad, otro teléfono). No se admiten WhatsApp para Windows ni WearOS. Al conectar se desvinculan todos y hay que volver a vincularlos.
- **Qué se pierde en la app:** mensajes temporales, ver una vez, ubicación en tiempo real y listas de difusión (estas quedan de solo lectura). Las llamadas, las etiquetas y las respuestas rápidas siguen funcionando en la app.
- **Costo:** lo que se envía desde la app sigue siendo gratis; lo que envía el bot por la API se cobra con la tarifa de la Cloud API.
- **Requisitos:**
  1. Ser **Tech Provider** (o Solution Partner):
     - Verificar el negocio en Meta, con documentos del consultorio.
     - Pasar App Review con dos videos: enviar un mensaje y crear una plantilla.
     - Obtener acceso avanzado a `whatsapp_business_messaging` y `whatsapp_business_management`.
  2. Implementar **Embedded Signup** (versión 4) con registro de sesión.
  3. Tener el **webhook funcionando**, suscrito además a `history`, `smb_message_echoes`, `smb_app_state_sync` y `account_update`.
  4. Usar la app WhatsApp Business 2.24.17 o superior. El número no puede estar en ningún portafolio, página de Facebook ni bandeja de Meta Business Suite.

## Decisión

**Coexistencia como meta, con la bandeja del panel como base.**

1. La Fase 1 construye lo que sirve en los dos caminos: el webhook, el bot y la bandeja del panel. No cambia nada del plan.
2. En paralelo se inicia la **verificación del negocio** en Meta. Es lo que más tarda y además sube los límites de envío.
3. Después vienen App Review como Tech Provider, Embedded Signup y el manejo de los ecos (`smb_message_echoes`). Cuando la secretaria escribe desde el celular, el bot se pausa en esa conversación.
4. Si Meta no aprueba a tiempo, se aplica la opción C de ADR-0011 tal como está. No hace falta un teléfono nuevo en ningún caso.

## Consecuencias

- El doctor no necesita otro número.
- Trabajo extra estimado: la página de Embedded Signup, el manejo de ecos e historial, la pausa del bot y el expediente de App Review. Los tiempos de Meta no dependen de nosotros.
- Riesgo por verificar: si un mismo portafolio puede ser a la vez el Tech Provider y el cliente que se conecta por Embedded Signup. Si no, el portafolio de la app y el del número deben ser distintos.
- Con coexistencia, dos personas pueden contestar el mismo chat a la vez (el bot y la secretaria). Hace falta una regla clara de quién tiene el turno.

## Alternativas

- **Opción C de ADR-0011, sin coexistencia.** Bot y respuesta manual desde el panel, en cualquier cantidad de dispositivos y personas por el navegador. Se pierde el uso del número desde la app del celular, incluidas las llamadas.
- **BSP con coexistencia.** Más rápido de habilitar, pero con costo mensual e intermediario ([[0005-whatsapp-cloud-api-directo]]).
- **Número nuevo solo para el bot.** El doctor lo ofreció. Divide a los pacientes entre dos números.

## Conexiones

- [[0011-numero-whatsapp-coexistencia]]
- [[0005-whatsapp-cloud-api-directo]]
- [[respuestas-doctor-cuestionario]]
- [[whatsapp-integration]]
- [[README-decisiones]]
