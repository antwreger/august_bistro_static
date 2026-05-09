-- 008_admin_password_reset.sql
-- Adds the admin email and one-time password reset token fields.

alter table public.admin_auth
  add column if not exists admin_email text,
  add column if not exists reset_token_hash text,
  add column if not exists reset_token_expires_at timestamptz,
  add column if not exists reset_token_used_at timestamptz;
