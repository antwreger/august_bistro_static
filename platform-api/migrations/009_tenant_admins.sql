-- 009_tenant_admins.sql
-- Associates DB-backed tenant admin rows with tenants.

alter table public.admin_auth
  add column if not exists tenant_id uuid;

alter table public.admin_auth
  drop constraint if exists admin_auth_singleton;

do $$
begin
  if not exists (
    select 1
    from information_schema.table_constraints
    where table_schema = 'public'
      and table_name = 'admin_auth'
      and constraint_name = 'admin_auth_tenant_id_fkey'
  ) then
    alter table public.admin_auth
      add constraint admin_auth_tenant_id_fkey
      foreign key (tenant_id)
      references public.tenants(id)
      on delete cascade;
  end if;
end $$;

create unique index if not exists idx_admin_auth_tenant_id
  on public.admin_auth (tenant_id)
  where tenant_id is not null;

create index if not exists idx_admin_auth_username
  on public.admin_auth (username);

with only_tenant as (
  select id
  from public.tenants
  group by id
  having (select count(*) from public.tenants) = 1
)
update public.admin_auth aa
set
  tenant_id = only_tenant.id,
  updated_at = now()
from only_tenant
where aa.id = 'primary'
  and aa.tenant_id is null;
