const TENANT_BY_SLUG_QUERY = `
  SELECT id, slug, name, active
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
    i.updated_at,
    i.updated_at::text AS revision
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

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    (value || '').toString().trim()
  )
}

function getCategoryLookupKey(value) {
  const name = normalizeCategoryName(value)
  return slugify(name) || name.toLowerCase()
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

export async function requireTenant(pool, tenantSlug) {
  const tenant = await getTenantBySlug(pool, tenantSlug)

  if (!tenant || tenant.active === false) {
    throw createError('TENANT_NOT_FOUND', `Tenant "${tenantSlug}" not found`, {
      tenantSlug,
    })
  }

  return tenant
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

export async function replaceItemsByTenant(pool, tenantSlug, items) {
  const tenant = await requireTenant(pool, tenantSlug)
  const normalized = (Array.isArray(items) ? items : [])
    .map((item) => {
      const category = normalizeCategoryName(item?.category)
      const categoryKey = getCategoryLookupKey(category)
      const name = (item?.name || '').toString().trim()

      return {
        category,
        categoryKey,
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
    .filter((item) => item.category && item.categoryKey && item.name)

  const categoryDescriptors = Array.from(
    normalized
      .reduce((map, item) => {
        if (!map.has(item.categoryKey)) {
          map.set(item.categoryKey, {
            key: item.categoryKey,
            name: item.category,
            normalizedName: item.category.toLowerCase(),
            slug: slugify(item.category) || null,
          })
        }
        return map
      }, new Map())
      .values()
  )
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const categoryIdsByKey = new Map()
    const categoryIdsToReset = new Set()
    const duplicateCategoryIdsToDelete = new Set()

    if (categoryDescriptors.length > 0) {
      const incomingNames = categoryDescriptors.map((category) => category.normalizedName)
      const incomingSlugs = categoryDescriptors
        .map((category) => category.slug)
        .filter(Boolean)

      const { rows: existingCategoryRows } = await client.query(
        `
          SELECT id, name, slug, sort_order
          FROM public.categories
          WHERE tenant_id = $1
            AND (
              lower(name) = ANY($2::text[])
              OR lower(coalesce(slug, '')) = ANY($3::text[])
            )
          ORDER BY sort_order ASC, name ASC
        `,
        [tenant.id, incomingNames, incomingSlugs]
      )

      const existingRowsByKey = new Map()
      for (const row of existingCategoryRows) {
        const key = getCategoryLookupKey(row.slug || row.name)
        const rows = existingRowsByKey.get(key) || []
        rows.push(row)
        existingRowsByKey.set(key, rows)
      }

      for (let index = 0; index < categoryDescriptors.length; index += 1) {
        const descriptor = categoryDescriptors[index]
        const sortOrder = (index + 1) * 10
        const matchingRows = existingRowsByKey.get(descriptor.key) || []
        const canonicalRow = matchingRows[0]

        if (canonicalRow) {
          await client.query(
            `
              UPDATE public.categories
              SET
                slug = $3,
                sort_order = $4,
                updated_at = now()
              WHERE tenant_id = $1
                AND id = $2
            `,
            [tenant.id, canonicalRow.id, descriptor.slug, sortOrder]
          )

          categoryIdsByKey.set(descriptor.key, canonicalRow.id)

          for (const row of matchingRows) {
            categoryIdsToReset.add(row.id)
            if (row.id !== canonicalRow.id) {
              duplicateCategoryIdsToDelete.add(row.id)
            }
          }
        } else {
          const { rows } = await client.query(
            `
              INSERT INTO public.categories (tenant_id, name, slug, sort_order)
              VALUES ($1, $2, $3, $4)
              RETURNING id
            `,
            [tenant.id, descriptor.name, descriptor.slug, sortOrder]
          )

          const insertedId = rows[0]?.id
          if (insertedId) {
            categoryIdsByKey.set(descriptor.key, insertedId)
            categoryIdsToReset.add(insertedId)
          }
        }
      }
    }

    const categoryIds = Array.from(categoryIdsToReset)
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

    const duplicateCategoryIds = Array.from(duplicateCategoryIdsToDelete)
    if (duplicateCategoryIds.length > 0) {
      await client.query(
        `
          DELETE FROM public.categories
          WHERE tenant_id = $1
            AND id = ANY($2::uuid[])
        `,
        [tenant.id, duplicateCategoryIds]
      )
    }

    for (let index = 0; index < normalized.length; index += 1) {
      const item = normalized[index]
      const categoryId = categoryIdsByKey.get(item.categoryKey)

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
    return {
      itemCount: normalized.length,
      categoryCount: categoryDescriptors.length,
    }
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

export async function deleteTenantContent(pool, tenantSlug, key) {
  const tenant = await requireTenant(pool, tenantSlug)

  const { rows } = await pool.query(
    `
      DELETE FROM public.tenant_content
      WHERE tenant_id = $1
        AND key = $2
      RETURNING key
    `,
    [tenant.id, key]
  )

  if (!rows[0]) {
    throw createError('CONTENT_NOT_FOUND', `Content key "${key}" not found`, {
      tenantSlug,
      contentKey: key,
    })
  }

  return {
    key: rows[0].key,
    deleted: true,
  }
}

export async function deleteItemByTenant(pool, tenantSlug, itemId) {
  if (!isUuid(itemId)) {
    throw createError('INVALID_ITEM_ID', `Invalid item id "${itemId}"`, {
      itemId,
    })
  }

  const tenant = await requireTenant(pool, tenantSlug)
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `
        DELETE FROM public.items
        WHERE tenant_id = $1
          AND id = $2
        RETURNING id, category_id
      `,
      [tenant.id, itemId]
    )

    const deletedItem = rows[0]

    if (!deletedItem) {
      throw createError('ITEM_NOT_FOUND', `Item "${itemId}" not found`, {
        tenantSlug,
        itemId,
      })
    }

    const { rowCount: remainingItems } = await client.query(
      `
        SELECT 1
        FROM public.items
        WHERE tenant_id = $1
          AND category_id = $2
        LIMIT 1
      `,
      [tenant.id, deletedItem.category_id]
    )

    let deletedCategory = false

    if (remainingItems === 0) {
      const { rowCount } = await client.query(
        `
          DELETE FROM public.categories
          WHERE tenant_id = $1
            AND id = $2
        `,
        [tenant.id, deletedItem.category_id]
      )
      deletedCategory = rowCount > 0
    }

    await client.query('COMMIT')

    return {
      id: deletedItem.id,
      deleted: true,
      deletedCategory,
    }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

// A caller-generated UUID makes retrying a create safe after a lost response.
export async function saveItemByTenant(pool, tenantSlug, itemId, payload) {
  if (!isUuid(itemId)) throw createError('INVALID_ITEM_ID', 'Invalid item id', { itemId })
  const { item, revision } = payload || {}
  const price = Number(item?.price_text)
  if (!item || typeof item.name !== 'string' || !item.name.trim() ||
      !['whiskey', 'rum'].includes(item.category) ||
      item.price_text === '' || item.price_text == null || !Number.isFinite(price) || price < 0 ||
      typeof item.is_active !== 'boolean' ||
      !item.metadata || typeof item.metadata !== 'object' || Array.isArray(item.metadata) ||
      (revision !== null && typeof revision !== 'string')) {
    throw createError('INVALID_ITEM', 'Kontrollera namn, kategori och pris.')
  }
  const stock = item.metadata.lagerantal
  if (stock !== '' && stock != null && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) {
    throw createError('INVALID_ITEM', 'Antal på lager måste vara ett heltal som är minst noll.')
  }
  const tenant = await requireTenant(pool, tenantSlug)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Serialize creates and edits for this venue, including requests for a new UUID.
    await client.query('SELECT id FROM public.tenants WHERE id = $1 FOR UPDATE', [tenant.id])
    const existing = await client.query(
      'SELECT *, updated_at::text AS revision FROM public.items WHERE tenant_id = $1 AND id = $2 FOR UPDATE',
      [tenant.id, itemId]
    )
    const current = existing.rows[0]
    if (current && current.revision !== revision) {
      const same = current.name === item.name.trim() &&
        current.price_text === String(item.price_text) && current.is_active === item.is_active &&
        (current.description || '') === (item.description || '') &&
        Object.keys(item.metadata).every(key => JSON.stringify(current.metadata?.[key]) === JSON.stringify(item.metadata[key]))
      if (same) {
        await client.query('COMMIT')
        return { id: itemId, revision: current.revision }
      }
    }
    if ((current && current.revision !== revision) || (!current && revision !== null)) {
      throw createError('ITEM_CONFLICT', 'Flaskan har ändrats eller tagits bort. Ladda om listan innan du försöker igen.')
    }
    let categoryId = current?.category_id
    if (!current) {
      const category = await client.query(
        'SELECT id FROM public.categories WHERE tenant_id = $1 AND (lower(name) = ANY($2::text[]) OR lower(slug) = ANY($2::text[])) ORDER BY sort_order, name LIMIT 1',
        [tenant.id, item.category === 'whiskey' ? ['whiskey', 'whisky'] : ['rum', 'rom', 'rums']]
      )
      categoryId = category.rows[0]?.id
      if (!categoryId) {
        const created = await client.query(
          'INSERT INTO public.categories (tenant_id, name, slug, sort_order) VALUES ($1, $2, $2, $3) RETURNING id',
          [tenant.id, item.category, item.category === 'whiskey' ? 10 : 20]
        )
        categoryId = created.rows[0].id
      }
    }
    const values = [tenant.id, itemId, categoryId, item.name.trim(), item.description || null,
      String(item.price_text), item.is_active, JSON.stringify(item.metadata)]
    const result = current
      ? await client.query(`UPDATE public.items SET name = $4, description = $5, price_text = $6,
          is_active = $7, metadata = (metadata - 'ålder' - 'rökighet' - 'importör') || $8::jsonb, updated_at = clock_timestamp()
          WHERE tenant_id = $1 AND id = $2 AND category_id = $3 RETURNING id, updated_at::text AS revision`, values)
      : await client.query(`INSERT INTO public.items (tenant_id, id, category_id, name, description, price_text, is_active, metadata)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id, updated_at::text AS revision`, values)
    await client.query('COMMIT')
    return result.rows[0]
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
