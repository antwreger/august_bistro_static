create extension if not exists "uuid-ossp";

create table tenants (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  name text not null,
  created_at timestamptz default now()
);

create table bottles (
  id uuid primary key default uuid_generate_v4(),
  tenant_id uuid references tenants(id) on delete cascade,

  category text not null,

  namn text,
  alder text,
  procent text,
  fat text,
  rokighet text,

  destilleri text,
  region text,
  land text,
  stil text,
  importor text,
  buteljerare text,

  fritext text,
  pris text,

  created_at timestamptz default now(),
  updated_at timestamptz default now()
);