-- Permisos de la migración de la Fase 2 (fase-2-auditoria). Sin datos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

set local role anon;
select throws_ok($$ select public.reclamar_recordatorio(now()) $$, '42501', null, 'anónimo: no toma recordatorios');
reset role;
set local role authenticated;
select throws_ok($$ select public.reclamar_recordatorio(now()) $$, '42501', null, 'personal: no toma recordatorios');
reset role;
set local role service_role;
select lives_ok($$ select public.reclamar_recordatorio('2000-01-01T00:00:00Z') $$, 'servicio: toma recordatorios');
reset role;

select * from finish();
rollback;
