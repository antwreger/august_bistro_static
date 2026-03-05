const TENANT_BY_SLUG_QUERY = `
  SELECT id, slug, name
  FROM public.tenants
  WHERE slug = $1
  LIMIT 1
`

const CATEGORIES_BY_TENANT_QUERY = `
  SELECT
    c.id,
    c.tenant_id,
    c.name,
    c.slug,
    c.sort_order,
    c.created_at,
    c.updated_at
  FROM public.categories c
  WHERE c.tenant_id = $1
  ORDER BY c.sort_order ASC, c.name ASC
`

const CONTENT_BY_TENANT_AND_KEY_QUERY = `
  SELECT
    tc.key,
    tc.value,
    tc.updated_at
  FROM public.tenant_content tc
  WHERE tc.tenant_id = $1
    AND tc.key = $2
  LIMIT 1
`

const ITEMS_BASE_QUERY = `
  SELECT
    i.id,
    i.tenant_id,
    i.category_id,
    c.name AS category,
    c.slug AS category_slug,
    c.sort_order AS category_sort_order,
    i.name,
    i.description,
    i.price_text,
    i.is_active,
    i.sort_order,
    i.metadata,
    i.created_at,
    i.updated_at
  FROM public.items i
  JOIN public.categories c
    ON c.tenant_id = i.tenant_id
   AND c.id = i.category_id
  WHERE i.tenant_id = $1
`

function createError(code, message, extra = {}) {
  const err = new Error(message)
  err.code = code
  Object.assign(err, extra)
  return err
}

async function getTenantBySlug(pool, tenantSlug) {
  const { rows } = await pool.query(TENANT_BY_SLUG_QUERY, [tenantSlug])
  return rows[0] || null
}

async function requireTenant(pool, tenantSlug) {
  const tenant = await getTenantBySlug(pool, tenantSlug)

  if (!tenant) {
    throw createError('TENANT_NOT_FOUND', `Tenant "${tenantSlug}" not found`, {
      tenantSlug,
    })
  }

  return tenant
}

function mapItemToLegacyBottleRow(item) {
  const meta = item.metadata || {}
  const alder = meta['ålder'] ?? meta.alder ?? ''
  const rokighet = meta['rökighet'] ?? meta.rokighet ?? ''
  const importor = meta['importör'] ?? meta.importor ?? ''

  return {
    id: item.id,
    tenant_id: item.tenant_id,
    category: item.category,
    namn: item.name ?? meta.namn ?? '',
    alder,
    procent: meta.procent ?? '',
    fat: meta.fat ?? '',
    rokighet,
    destilleri: meta.destilleri ?? '',
    region: meta.region ?? '',
    land: meta.land ?? '',
    stil: meta.stil ?? '',
    importor,
    buteljerare: meta.buteljerare ?? '',
    fritext: item.description ?? meta.fritext ?? '',
    pris: item.price_text ?? meta.pris ?? '',
    created_at: item.created_at,
    updated_at: item.updated_at,
  }
}

export async function getItemsByTenant(pool, tenantSlug, options = {}) {
  const tenant = await requireTenant(pool, tenantSlug)
  const { category, activeOnly = true } = options

  let query = ITEMS_BASE_QUERY
  const params = [tenant.id]
  let nextParam = 2

  if (activeOnly === true) {
    query += `
    AND i.is_active = true
`
  }

  if (typeof category === 'string' && category.trim()) {
    query += `
    AND (
      lower(c.name) = lower($${nextParam})
      OR lower(coalesce(c.slug, '')) = lower($${nextParam})
    )
`
    params.push(category.trim())
    nextParam += 1
  }

  query += `
  ORDER BY
    c.sort_order ASC,
    c.name ASC,
    i.sort_order ASC,
    i.name ASC
`

  const { rows } = await pool.query(query, params)
  return rows
}

export async function getCategoriesByTenant(pool, tenantSlug) {
  const tenant = await requireTenant(pool, tenantSlug)
  const { rows } = await pool.query(CATEGORIES_BY_TENANT_QUERY, [tenant.id])
  return rows
}

export async function getTenantContent(pool, tenantSlug, key) {
  const tenant = await requireTenant(pool, tenantSlug)
  const { rows } = await pool.query(CONTENT_BY_TENANT_AND_KEY_QUERY, [
    tenant.id,
    key,
  ])

  if (!rows[0]) {
    throw createError('CONTENT_NOT_FOUND', `Content key "${key}" not found`, {
      tenantSlug,
      contentKey: key,
    })
  }

  return rows[0]
}

export async function getLegacyBottlesByTenant(pool, tenantSlug) {
  const rows = await getItemsByTenant(pool, tenantSlug, { activeOnly: true })
  return rows.map(mapItemToLegacyBottleRow)
}
