-- 010_tenant_active.sql
-- Adds a non-destructive tenant disable flag.

alter table public.tenants
  add column if not exists active boolean not null default true;
