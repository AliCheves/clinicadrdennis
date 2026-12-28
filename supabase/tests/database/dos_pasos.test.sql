-- Segundo factor exigido por la base (migración 20261228000002). Datos ficticios.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a3', 'secretaria3@prueba.local', 'authenticated', 'authenticated');
insert into public.staff_users (auth_user_id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a3', 'Secretaria de Prueba', 'secretaria');

create function pg_temp.como(p_aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000a3', 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
end $$;

select pg_temp.como('aal1');
select ok(public.is_staff(), 'sin factor inscrito: entra con contraseña');
reset role;

insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000000a3', 'totp', 'verified', now(), now());

select pg_temp.como('aal1');
select ok(not public.is_staff(), 'con factor inscrito: la contraseña sola no da acceso');
reset role;
select pg_temp.como('aal2');
select ok(public.is_staff(), 'con el segundo paso: tiene acceso');
reset role;

select * from finish();
rollback;
