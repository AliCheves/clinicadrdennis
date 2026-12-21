-- Pruebas de la migración de la Fase 1 (fase-1-auditoria §9). Datos 100 % ficticios.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000d2', 'doctor2@prueba.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'secretaria2@prueba.local', 'authenticated', 'authenticated');
insert into public.staff_users (auth_user_id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000000d2', 'Doctor de Prueba', 'doctor', true),
  ('00000000-0000-0000-0000-0000000000a2', 'Secretaria de Prueba', 'secretaria', true);
insert into public.patients (id, full_name, phone_e164, dui_encrypted, dui_hash, source) values
  ('20000000-0000-0000-0000-000000000001', 'Paciente de Prueba 01', '+50370000011', '\x01aabbcc', '\x0202', 'semilla');

create function pg_temp.como(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

-- El DUI solo lo escribe el servidor --------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
select throws_ok(
  $$ update public.patients set dui_encrypted = '\x00' where id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'secretaria: no sobrescribe el DUI cifrado');
select throws_ok(
  $$ update public.patients set dui_hash = '\x00' where id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'secretaria: no sobrescribe el hash del DUI');
select lives_ok(
  $$ update public.patients set email = 'paciente@ejemplo.test' where id = '20000000-0000-0000-0000-000000000001' $$,
  'secretaria: sí corrige el correo');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000d2');
select throws_ok(
  $$ update public.patients set dui_encrypted = '\x00' where id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'doctor: tampoco escribe el DUI desde el navegador');
-- La reserva del bot es solo del servidor ------------------------------------------------
select throws_ok(
  $$ select public.reservar_cita_bot('20000000-0000-0000-0000-000000000001', 2::smallint, '2027-02-01T19:00:00Z', '2027-02-01T19:30:00Z') $$,
  '42501', null, 'doctor: no ejecuta reservar_cita_bot');
reset role;

set local role anon;
select throws_ok(
  $$ select public.reservar_cita_bot('20000000-0000-0000-0000-000000000001', 2::smallint, '2027-02-01T19:00:00Z', '2027-02-01T19:30:00Z') $$,
  '42501', null, 'anónimo: no ejecuta reservar_cita_bot');
reset role;

-- Sin doble cita del bot -------------------------------------------------------------------
set local role service_role;
select isnt(
  public.reservar_cita_bot('20000000-0000-0000-0000-000000000001', 2::smallint, '2027-02-01T19:00:00Z', '2027-02-01T19:30:00Z'),
  null, 'servicio: reserva una hora libre');
select is(
  public.reservar_cita_bot('20000000-0000-0000-0000-000000000001', 2::smallint, '2027-02-01T19:15:00Z', '2027-02-01T19:45:00Z'),
  null, 'servicio: no reserva una hora que se traslapa');
reset role;

-- Mensajes que el bot no procesa -------------------------------------------------------------
insert into public.conversations (id, wa_phone) values ('30000000-0000-0000-0000-000000000001', '+50370000011');
select lives_ok(
  $$ insert into public.messages (conversation_id, direction, kind) values ('30000000-0000-0000-0000-000000000001', 'in', 'otro') $$,
  'messages acepta el tipo otro');

select * from finish();
rollback;
