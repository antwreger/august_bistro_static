-- 002_categories_items.sql

-- for flexible item fields (ingredients, abv, vintage, allergens, etc)
-- jsonb is built-in; no extension needed

create table if not exists categories (
  tenant_id uuid not null references tenants(id) on delete cascade,
  id uuid not null default uuid_generate_v4(),
  name text not null,
  slug text, -- optional, for stable URLs if you want later
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, id),
  unique (tenant_id, name)
);

create index if not exists idx_categories_tenant_sort
  on categories (tenant_id, sort_order, name);

create table if not exists items (
  tenant_id uuid not null references tenants(id) on delete cascade,
  id uuid not null default uuid_generate_v4(),

  category_id uuid not null,
  -- composite FK: category belongs to same tenant
  foreign key (tenant_id, category_id) references categories (tenant_id, id) on delete cascade,

  name text not null,
  description text,
  price_text text,           -- "155kr" or "13 kr/cl" etc (keeps it universal)
  is_active boolean not null default true,
  sort_order int not null default 0,

  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (tenant_id, id)
);

create index if not exists idx_items_tenant_category_sort
  on items (tenant_id, category_id, sort_order, name);

create index if not exists idx_items_metadata_gin
  on items using gin (metadata);