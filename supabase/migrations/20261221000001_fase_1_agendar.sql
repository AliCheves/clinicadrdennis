-- Fase 1 — Agendar por WhatsApp con Google Calendar.
-- Diseño: docs/plans/fase-1-auditoria.md §4, §6 y §9.

-- Mensajes que el bot no procesa (fotos, audios, ubicaciones) ---------------------
alter table public.messages drop constraint messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('texto', 'boton', 'lista', 'plantilla', 'otro'));

-- Cuándo la secretaria tomó la conversación (bot en pausa) -------------------------
alter table public.conversations add column paused_at timestamptz;
create trigger conversations_updated_at before update on public.conversations
  for each row execute function public.set_updated_at();

-- El DUI solo lo escribe el servidor: la secretaria no lo lee y tampoco puede sobrescribirlo.
revoke update on public.patients from authenticated;
grant update (full_name, phone_e164, birth_date, email, consent_at, consent_text_version, source)
  on public.patients to authenticated;

-- Reserva del bot sin doble cita (bot contra bot) ----------------------------------
-- Toma un bloqueo asesor por día local, revisa que ninguna cita activa se traslape y
-- solo entonces inserta. La secretaria puede sobreagendar a mano en Calendar (ADR-0016);
-- esto solo impide que el bot agende dos pacientes en la misma hora.
create function public.reservar_cita_bot(
  p_patient_id uuid,
  p_type_id smallint,
  p_starts_at timestamptz,
  p_ends_at timestamptz
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_ends_at <= p_starts_at then
    raise exception 'rango inválido' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtext('reserva:' || to_char(p_starts_at at time zone 'America/El_Salvador', 'YYYY-MM-DD'))
  );

  if exists (
    select 1 from public.appointments
    where status in ('programada', 'confirmada')
      and starts_at < p_ends_at
      and ends_at > p_starts_at
  ) then
    return null;  -- ocupada
  end if;

  insert into public.appointments (patient_id, type_id, starts_at, ends_at, status, source)
  values (p_patient_id, p_type_id, p_starts_at, p_ends_at, 'programada', 'bot')
  returning id into v_id;

  return v_id;
end;
$$;
revoke all on function public.reservar_cita_bot(uuid, smallint, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.reservar_cita_bot(uuid, smallint, timestamptz, timestamptz) to service_role;
