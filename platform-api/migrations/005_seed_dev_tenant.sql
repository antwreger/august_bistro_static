-- 005_seed_dev_tenant.sql
-- Local/dev seed data for tenant-scoped API testing.
-- Idempotent: safe to re-run.

with upsert_tenant as (
  insert into public.tenants (slug, name)
  values ('dev_tenant', 'Development Tenant')
  on conflict (slug)
  do update set name = excluded.name
  returning id
),
tenant_ref as (
  select id from upsert_tenant
  union all
  select t.id
  from public.tenants t
  where t.slug = 'dev_tenant'
  limit 1
)
insert into public.categories (tenant_id, id, name, slug, sort_order)
select
  tr.id,
  uuid_generate_v5(
    '1f41af26-cc56-4cbf-bd7a-cf1f8f17e6f0'::uuid,
    concat('dev_tenant:category:', v.slug)
  ),
  v.name,
  v.slug,
  v.sort_order
from tenant_ref tr
cross join (
  values
    ('Whiskey', 'whiskey', 10),
    ('Rum', 'rum', 20)
) as v(name, slug, sort_order)
on conflict (tenant_id, name)
do update set
  slug = excluded.slug,
  sort_order = excluded.sort_order,
  updated_at = now();

with tenant_ref as (
  select id
  from public.tenants
  where slug = 'dev_tenant'
  limit 1
),
category_map as (
  select c.id, c.slug, c.tenant_id
  from public.categories c
  join tenant_ref tr on tr.id = c.tenant_id
)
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
  cm.tenant_id,
  uuid_generate_v5(
    '1f41af26-cc56-4cbf-bd7a-cf1f8f17e6f0'::uuid,
    concat('dev_tenant:item:', v.item_slug)
  ) as id,
  cm.id as category_id,
  v.name,
  v.description,
  v.price_text,
  true,
  v.sort_order,
  v.metadata
from category_map cm
join (
  values
    (
      'whiskey',
      'lagavulin-16',
      'Lagavulin 16',
      'Classic Islay single malt',
      '12',
      10,
      jsonb_build_object(
        'alder', '16',
        'procent', '43 %vol',
        'fat', 'ex-bourbon',
        'rokighet', 'hög',
        'destilleri', 'Lagavulin',
        'region', 'Islay',
        'land', 'Skottland',
        'stil', 'Single Malt',
        'importor', 'Dev Import',
        'buteljerare', 'Diageo',
        'fritext', 'Seed data for dev tenant'
      )
    ),
    (
      'whiskey',
      'ardbeg-10',
      'Ardbeg 10',
      'Smoky house style',
      '13',
      20,
      jsonb_build_object(
        'alder', '10',
        'procent', '46 %vol',
        'fat', 'ex-bourbon',
        'rokighet', 'hög',
        'destilleri', 'Ardbeg',
        'region', 'Islay',
        'land', 'Skottland',
        'stil', 'Single Malt',
        'importor', 'Dev Import',
        'buteljerare', 'Ardbeg Distillery',
        'fritext', 'Seed data for dev tenant'
      )
    ),
    (
      'rum',
      'el-dorado-12',
      'El Dorado 12',
      'Demerara style rum',
      '10',
      10,
      jsonb_build_object(
        'alder', '12',
        'procent', '40 %vol',
        'fat', 'ex-bourbon',
        'rokighet', 'låg',
        'destilleri', 'Demerara Distillers',
        'region', 'Demerara',
        'land', 'Guyana',
        'stil', 'Dark Rum',
        'importor', 'Dev Import',
        'buteljerare', 'El Dorado',
        'fritext', 'Seed data for dev tenant'
      )
    ),
    (
      'rum',
      'plantation-xaymaca',
      'Plantation Xaymaca',
      'Jamaican blended rum',
      '9',
      20,
      jsonb_build_object(
        'alder', 'NAS',
        'procent', '43 %vol',
        'fat', 'blend',
        'rokighet', 'låg',
        'destilleri', 'Long Pond / Clarendon',
        'region', 'Jamaica',
        'land', 'Jamaica',
        'stil', 'Blended Rum',
        'importor', 'Dev Import',
        'buteljerare', 'Plantation',
        'fritext', 'Seed data for dev tenant'
      )
    )
) as v(
  category_slug,
  item_slug,
  name,
  description,
  price_text,
  sort_order,
  metadata
) on v.category_slug = cm.slug
on conflict (tenant_id, id)
do update set
  category_id = excluded.category_id,
  name = excluded.name,
  description = excluded.description,
  price_text = excluded.price_text,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order,
  metadata = excluded.metadata,
  updated_at = now();

with tenant_ref as (
  select id
  from public.tenants
  where slug = 'dev_tenant'
  limit 1
)
insert into public.tenant_content (tenant_id, key, value)
select
  tr.id,
  'hours',
  jsonb_build_object(
    'lines',
    jsonb_build_array(
      'Måndag - Torsdag: 16:00 - 22:00',
      'Fredag - Lördag: 16:00 - 23:30',
      'Söndag: Stängt'
    ),
    'extraLines',
    jsonb_build_array('Helgdagar kan avvika.')
  )
from tenant_ref tr
on conflict (tenant_id, key)
do update set
  value = excluded.value,
  updated_at = now();
