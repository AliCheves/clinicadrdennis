-- Fase 2 — Recordatorios por WhatsApp y correo.
-- Diseño: docs/plans/fase-2-auditoria.md. Idempotencia: ADR-0012.

alter table public.reminders
  add column cita_at             timestamptz,  -- hora de la cita para la que se programó; si cambia, se vuelve a programar
  add column claimed_at          timestamptz,  -- cuándo una ejecución del cron lo tomó para enviarlo
  add column no_reply_checked_at timestamptz;  -- cuándo se revisó si el paciente respondió

update public.reminders r set cita_at = a.starts_at
  from public.appointments a where a.id = r.appointment_id;

create index reminders_no_reply_idx on public.reminders (sent_at)
  where kind = 'dos_dias' and channel = 'whatsapp' and no_reply_checked_at is null;

-- Toma UN recordatorio vencido. Dos ejecuciones simultáneas del cron nunca toman el mismo.
-- Uno por llamada: si el proceso muere, a lo sumo queda uno en duda (y no se reenvía).
create function public.reclamar_recordatorio(p_ahora timestamptz)
returns setof public.reminders
language sql security definer
set search_path = ''
as $$
  update public.reminders set claimed_at = p_ahora
  where id = (
    select id from public.reminders
    where status = 'pendiente' and claimed_at is null and scheduled_for <= p_ahora
    order by scheduled_for
    limit 1
    for update skip locked
  )
  returning *;
$$;
revoke all on function public.reclamar_recordatorio(timestamptz) from public, anon, authenticated;
grant execute on function public.reclamar_recordatorio(timestamptz) to service_role;
