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

const CONTENT_BY_TENANT_QUERY = `
  SELECT
    tc.key,
    tc.value,
    tc.updated_at
  FROM public.tenant_content tc
  WHERE tc.tenant_id = $1
  ORDER BY tc.key ASC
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

function normalizeCategoryName(value) {
  return (value || '').toString().trim()
}

function slugify(value) {
  return (value || '')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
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

export async function getTenantContents(pool, tenantSlug) {
  const tenant = await requireTenant(pool, tenantSlug)
  const { rows } = await pool.query(CONTENT_BY_TENANT_QUERY, [tenant.id])
  return rows
}

export async function getLegacyBottlesByTenant(pool, tenantSlug) {
  const rows = await getItemsByTenant(pool, tenantSlug, { activeOnly: true })
  return rows.map(mapItemToLegacyBottleRow)
}

export async function replaceItemsByTenant(pool, tenantSlug, items) {
  const tenant = await requireTenant(pool, tenantSlug)
  const normalized = (Array.isArray(items) ? items : [])
    .map((item) => {
      const category = normalizeCategoryName(item?.category)
      const name = (item?.name || '').toString().trim()

      return {
        category,
        name,
        description:
          typeof item?.description === 'string'
            ? item.description.trim() || null
            : null,
        priceText:
          item?.price_text !== undefined && item?.price_text !== null
            ? item.price_text.toString().trim() || null
            : null,
        isActive: item?.is_active !== false,
        sortOrder:
          Number.isFinite(Number(item?.sort_order)) && Number(item?.sort_order) >= 0
            ? Number(item.sort_order)
            : null,
        metadata:
          item?.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata)
            ? item.metadata
            : {},
      }
    })
    .filter((item) => item.category && item.name)

  const categoryNames = Array.from(
    new Set(normalized.map((item) => item.category))
  )
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    for (let index = 0; index < categoryNames.length; index += 1) {
      const name = categoryNames[index]
      const slug = slugify(name) || null
      const sortOrder = (index + 1) * 10

      await client.query(
        `
          INSERT INTO public.categories (tenant_id, name, slug, sort_order)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (tenant_id, name)
          DO UPDATE SET
            slug = EXCLUDED.slug,
            updated_at = now()
        `,
        [tenant.id, name, slug, sortOrder]
      )
    }

    const categoryIdsByName = new Map()
    if (categoryNames.length > 0) {
      const { rows: categoryRows } = await client.query(
        `
          SELECT id, name
          FROM public.categories
          WHERE tenant_id = $1
            AND name = ANY($2::text[])
        `,
        [tenant.id, categoryNames]
      )

      for (const row of categoryRows) {
        categoryIdsByName.set(row.name, row.id)
      }

      const categoryIds = categoryRows.map((row) => row.id)
      if (categoryIds.length > 0) {
        await client.query(
          `
            DELETE FROM public.items
            WHERE tenant_id = $1
              AND category_id = ANY($2::uuid[])
          `,
          [tenant.id, categoryIds]
        )
      }
    }

    for (let index = 0; index < normalized.length; index += 1) {
      const item = normalized[index]
      const categoryId = categoryIdsByName.get(item.category)

      if (!categoryId) {
        continue
      }

      const sortOrder = item.sortOrder ?? (index + 1) * 10

      await client.query(
        `
          INSERT INTO public.items (
            tenant_id,
            category_id,
            name,
            description,
            price_text,
            is_active,
            sort_order,
            metadata
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
        `,
        [
          tenant.id,
          categoryId,
          item.name,
          item.description,
          item.priceText,
          item.isActive,
          sortOrder,
          JSON.stringify(item.metadata || {}),
        ]
      )
    }

    await client.query('COMMIT')
    return { itemCount: normalized.length, categoryCount: categoryNames.length }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function upsertTenantContent(pool, tenantSlug, key, value) {
  const tenant = await requireTenant(pool, tenantSlug)
  const payload = value === undefined ? null : value

  const { rows } = await pool.query(
    `
      INSERT INTO public.tenant_content (tenant_id, key, value)
      VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (tenant_id, key)
      DO UPDATE SET
        value = EXCLUDED.value,
        updated_at = now()
      RETURNING key, value, updated_at
    `,
    [tenant.id, key, JSON.stringify(payload)]
  )

  return rows[0]
}
