-- 007_admin_auth.sql
-- Stores the editable dashboard admin profile.
-- Existing ADMIN_USER / ADMIN_PASS values remain the bootstrap fallback until this
-- table contains the primary profile row.

create table if not exists public.admin_auth (
  id text primary key,
  username text not null,
  password_hash text not null,
  token_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_auth_singleton check (id = 'primary'),
  constraint admin_auth_username_not_blank check (length(btrim(username)) > 0),
  constraint admin_auth_password_hash_not_blank check (length(btrim(password_hash)) > 0)
);
