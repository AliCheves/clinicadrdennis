-- Autenticación en dos pasos (panel § Seguridad). La clave anónima es pública: sin esto, quien robe una
-- contraseña podría leer pacientes por la API REST sin pasar por la verificación del panel.
-- Con un segundo factor verificado, una sesión solo con contraseña (aal1) no tiene rol y RLS no devuelve nada.
create or replace function public.current_staff_role() returns public.staff_role
language sql stable security definer
set search_path = ''
as $$
  select role from public.staff_users
  where auth_user_id = auth.uid() and active
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
      )
    )
$$;
