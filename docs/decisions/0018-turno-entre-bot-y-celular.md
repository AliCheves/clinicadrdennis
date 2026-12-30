---
title: ADR-0018 — Quién tiene el turno entre el bot y el celular
status: aceptado
fecha: 2026-12-30
last_updated: 2026-12-30
---

# ADR-0018 — Quién tiene el turno entre el bot y el celular

**Estado:** Aceptado de forma provisional el 2026-12-30, por la delegación de Alí del 2026-12-28 ("i dont care what we need to do, just do it"). El consultorio todavía no lo ha probado.

## Contexto

[[0015-coexistencia-bot-y-celular]] deja el número en la app de WhatsApp Business y en la API a la vez, y pide una regla clara de quién contesta. Meta avisa por el webhook `smb_message_echoes` de cada mensaje que se envía, edita o borra desde la app o un dispositivo vinculado. No dice qué persona lo escribió. Si la secretaria trabaja solo desde el celular, no va a entrar al panel a devolver cada conversación al asistente.

## Decisión

- Cuando el consultorio escribe desde el celular, el bot se pausa en esa conversación. El mensaje aparece en el panel como "Consultorio (celular)".
- El bot vuelve a contestar cuando pasan 24 horas sin respuesta del consultorio y no hay un caso abierto. Empieza desde el menú. La regla vale también para las respuestas dadas desde el panel.
- Con un caso abierto, la pausa dura hasta que alguien lo resuelve o devuelve la conversación.
- Si el destinatario no es paciente ni ha escrito al consultorio, se registra el envío sin su texto.
- Lo que se borra en el celular se borra del panel, y lo que se edita se actualiza.
- No se importan los chats de los últimos 6 meses ni los contactos (`history`, `smb_app_state_sync`): pueden traer datos clínicos ([[0009-datos-sensibles]]).

## Consecuencias

- Las 24 horas viven en `src/modules/conversation/ecos.ts` (`HORAS_DE_PAUSA`); cambiarlas no toca la base.
- Los mensajes automáticos de la app (bienvenida y ausencia) podrían llegar como ecos y pausar el bot. Hay que apagarlos al conectar el número. <!-- verify: si Meta manda eco de los mensajes automáticos -->
- Probado solo con datos simulados según la documentación de Meta, no con un número real.

## Alternativas

- Pausa sin límite hasta devolver la conversación desde el panel: el bot quedaría mudo para casi todos los pacientes.
- Pausa de pocas horas: el bot podría meterse en una conversación que la secretaria sigue al día siguiente.

## Conexiones

- [[0015-coexistencia-bot-y-celular]]
- [[whatsapp-integration]]
- [[panel]]
- [[README-decisiones]]
