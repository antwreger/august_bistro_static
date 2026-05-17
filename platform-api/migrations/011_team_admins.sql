-- 011_team_admins.sql
-- Adds DB-backed A3B development team users alongside tenant admins.

alter table public.admin_auth
  add column if not exists account_type text not null default 'tenant';

update public.admin_auth
set account_type = 'tenant'
where account_type is null
  or btrim(account_type) = '';

do $$
begin
  if not exists (
    select 1
    from information_schema.table_constraints
    where table_schema = 'public'
      and table_name = 'admin_auth'
      and constraint_name = 'admin_auth_account_type_check'
  ) then
    alter table public.admin_auth
      add constraint admin_auth_account_type_check
      check (account_type in ('tenant', 'team'));
  end if;
end $$;

create index if not exists idx_admin_auth_account_type
  on public.admin_auth (account_type);
