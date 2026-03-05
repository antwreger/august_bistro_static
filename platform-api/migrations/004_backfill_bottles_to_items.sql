-- 004_backfill_bottles_to_items.sql
-- One-time backfill from legacy public.bottles to public.categories/public.items.
-- Idempotent: safe to re-run.

do $$
declare
  has_bottles_table boolean;
  has_tenant_id_column boolean;
  has_tenant_slug_column boolean;
begin
  select exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'bottles'
  )
  into has_bottles_table;

  if not has_bottles_table then
    raise notice 'Skipping 004_backfill_bottles_to_items: public.bottles table not found.';
    return;
  end if;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bottles'
      and column_name = 'tenant_id'
  )
  into has_tenant_id_column;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'bottles'
      and column_name = 'tenant_slug'
  )
  into has_tenant_slug_column;

  if has_tenant_id_column then
    insert into public.categories (tenant_id, name, slug, sort_order)
    select distinct
      b.tenant_id,
      trim(b.category) as name,
      nullif(
        regexp_replace(
          regexp_replace(lower(trim(b.category)), '[^a-z0-9]+', '-', 'g'),
          '(^-|-$)',
          '',
          'g'
        ),
        ''
      ) as slug,
      0 as sort_order
    from public.bottles b
    where b.tenant_id is not null
      and nullif(trim(b.category), '') is not null
    on conflict (tenant_id, name) do nothing;

    insert into public.items (
      tenant_id,
      id,
      category_id,
      name,
      description,
      price_text,
      is_active,
      sort_order,
      metadata
    )
    select
      b.tenant_id,
      uuid_generate_v5(
        '1f41af26-cc56-4cbf-bd7a-cf1f8f17e6f0'::uuid,
        concat(
          'legacy-bottle:',
          b.tenant_id::text,
          ':',
          coalesce(
            b.id::text,
            md5(
              concat_ws(
                '|',
                coalesce(b.namn, ''),
                coalesce(b.category, ''),
                coalesce(b.pris, ''),
                coalesce(b.created_at::text, '')
              )
            )
          )
        )
      ) as id,
      c.id as category_id,
      coalesce(nullif(trim(b.namn), ''), 'Unnamed item') as name,
      nullif(trim(b.fritext), '') as description,
      nullif(trim(b.pris), '') as price_text,
      true as is_active,
      row_number() over (
        partition by b.tenant_id, trim(b.category)
        order by b.created_at asc nulls last, b.id asc
      ) as sort_order,
      jsonb_strip_nulls(
        jsonb_build_object(
          'namn', nullif(trim(b.namn), ''),
          'alder', nullif(trim(b.alder), ''),
          'procent', nullif(trim(b.procent), ''),
          'fat', nullif(trim(b.fat), ''),
          'rokighet', nullif(trim(b.rokighet), ''),
          'destilleri', nullif(trim(b.destilleri), ''),
          'region', nullif(trim(b.region), ''),
          'land', nullif(trim(b.land), ''),
          'stil', nullif(trim(b.stil), ''),
          'importor', nullif(trim(b.importor), ''),
          'buteljerare', nullif(trim(b.buteljerare), ''),
          'fritext', nullif(trim(b.fritext), ''),
          'pris', nullif(trim(b.pris), '')
        )
      ) as metadata
    from public.bottles b
    join public.categories c
      on c.tenant_id = b.tenant_id
     and c.name = trim(b.category)
    where b.tenant_id is not null
      and nullif(trim(b.category), '') is not null
      and nullif(trim(b.namn), '') is not null
    on conflict (tenant_id, id) do nothing;

    return;
  end if;

  if has_tenant_slug_column then
    insert into public.categories (tenant_id, name, slug, sort_order)
    select distinct
      t.id as tenant_id,
      trim(b.category) as name,
      nullif(
        regexp_replace(
          regexp_replace(lower(trim(b.category)), '[^a-z0-9]+', '-', 'g'),
          '(^-|-$)',
          '',
          'g'
        ),
        ''
      ) as slug,
      0 as sort_order
    from public.bottles b
    join public.tenants t
      on t.slug = b.tenant_slug
    where nullif(trim(b.category), '') is not null
    on conflict (tenant_id, name) do nothing;

    insert into public.items (
      tenant_id,
      id,
      category_id,
      name,
      description,
      price_text,
      is_active,
      sort_order,
      metadata
    )
    select
      t.id as tenant_id,
      uuid_generate_v5(
        '1f41af26-cc56-4cbf-bd7a-cf1f8f17e6f0'::uuid,
        concat(
          'legacy-bottle:',
          t.id::text,
          ':',
          coalesce(
            b.id::text,
            md5(
              concat_ws(
                '|',
                coalesce(b.namn, ''),
                coalesce(b.category, ''),
                coalesce(b.pris, ''),
                coalesce(b.created_at::text, '')
              )
            )
          )
        )
      ) as id,
      c.id as category_id,
      coalesce(nullif(trim(b.namn), ''), 'Unnamed item') as name,
      nullif(trim(b.fritext), '') as description,
      nullif(trim(b.pris), '') as price_text,
      true as is_active,
      row_number() over (
        partition by t.id, trim(b.category)
        order by b.created_at asc nulls last, b.id asc
      ) as sort_order,
      jsonb_strip_nulls(
        jsonb_build_object(
          'namn', nullif(trim(b.namn), ''),
          'alder', nullif(trim(b.alder), ''),
          'procent', nullif(trim(b.procent), ''),
          'fat', nullif(trim(b.fat), ''),
          'rokighet', nullif(trim(b.rokighet), ''),
          'destilleri', nullif(trim(b.destilleri), ''),
          'region', nullif(trim(b.region), ''),
          'land', nullif(trim(b.land), ''),
          'stil', nullif(trim(b.stil), ''),
          'importor', nullif(trim(b.importor), ''),
          'buteljerare', nullif(trim(b.buteljerare), ''),
          'fritext', nullif(trim(b.fritext), ''),
          'pris', nullif(trim(b.pris), '')
        )
      ) as metadata
    from public.bottles b
    join public.tenants t
      on t.slug = b.tenant_slug
    join public.categories c
      on c.tenant_id = t.id
     and c.name = trim(b.category)
    where nullif(trim(b.category), '') is not null
      and nullif(trim(b.namn), '') is not null
    on conflict (tenant_id, id) do nothing;

    return;
  end if;

  raise notice 'Skipping 004_backfill_bottles_to_items: neither tenant_id nor tenant_slug exists on public.bottles.';
end $$;
