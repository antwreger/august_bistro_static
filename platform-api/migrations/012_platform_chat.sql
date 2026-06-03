-- 012_platform_chat.sql
-- Adds internal A3B platform team chat channels, messages, and attachments.

create table if not exists public.platform_chat_channels (
  id uuid primary key default uuid_generate_v4(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_chat_messages (
  id uuid primary key default uuid_generate_v4(),
  channel_id uuid not null references public.platform_chat_channels(id) on delete cascade,
  author_profile_id text not null,
  author_username text not null,
  body text not null default '',
  parent_message_id uuid references public.platform_chat_messages(id) on delete cascade,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_chat_attachments (
  id uuid primary key default uuid_generate_v4(),
  message_id uuid not null references public.platform_chat_messages(id) on delete cascade,
  original_name text not null,
  mime_type text not null,
  file_size bigint not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_chat_messages_channel_created
  on public.platform_chat_messages (channel_id, created_at);

create index if not exists idx_platform_chat_messages_parent_created
  on public.platform_chat_messages (parent_message_id, created_at);

create index if not exists idx_platform_chat_messages_pinned
  on public.platform_chat_messages (channel_id, is_pinned, created_at);

create index if not exists idx_platform_chat_attachments_message
  on public.platform_chat_attachments (message_id);

insert into public.platform_chat_channels (slug, name)
values
  ('general', 'General'),
  ('frontend', 'Frontend'),
  ('backend', 'Backend'),
  ('deployment', 'Deployment'),
  ('ideas', 'Ideas'),
  ('bugs', 'Bugs')
on conflict (slug) do nothing;
