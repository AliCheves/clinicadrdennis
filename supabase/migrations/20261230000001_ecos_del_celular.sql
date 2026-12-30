-- Coexistencia (ADR-0015, ADR-0018): mensajes que la secretaria envía desde la app de WhatsApp Business.
-- Meta no dice qué persona los escribió, así que no pueden llevar sent_by.

alter table public.messages
  add column from_app boolean not null default false,
  add constraint messages_from_app_saliente check (not from_app or (direction = 'out' and sent_by is null));
