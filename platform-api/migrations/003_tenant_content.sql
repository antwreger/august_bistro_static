-- 003_tenant_content.sql

create table if not exists tenant_content (
  tenant_id uuid not null references tenants(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, key)
);

create index if not exists idx_tenant_content_tenant_key
  on tenant_content (tenant_id, key);
