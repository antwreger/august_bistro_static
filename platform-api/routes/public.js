import { Router } from 'express'
import pool from '../db.js'
import {
  deleteItemByTenant,
  deleteTenantContent,
  getCategoriesByTenant,
  getItemsByTenant,
  getLegacyBottlesByTenant,
  getTenantContent,
  getTenantContents,
  replaceItemsByTenant,
  upsertTenantContent,
} from '../helpers/bottles.js'

const router = Router()
const LEGACY_BOTTLES_WARNING =
  '299 - "GET /api/public/:tenant/bottles is deprecated; use /api/public/:tenant/items"'

let hasLoggedBottlesDeprecation = false

function handleRouteError(res, err, defaultMessage) {
  if (err && err.code === 'TENANT_NOT_FOUND') {
    return res.status(404).json({ error: `Tenant "${err.tenantSlug}" not found` })
  }

  if (err && err.code === 'ITEM_NOT_FOUND') {
    return res.status(404).json({ error: `Item "${err.itemId}" not found` })
  }

  if (err && err.code === 'INVALID_ITEM_ID') {
    return res.status(400).json({ error: `Invalid item id "${err.itemId}"` })
  }

  if (err && err.code === 'CONTENT_NOT_FOUND') {
    return res
      .status(404)
      .json({ error: `Content key "${err.contentKey}" not found` })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

router.get('/:tenant/bottles', async (req, res) => {
  const { tenant } = req.params

  try {
    if (!hasLoggedBottlesDeprecation) {
      hasLoggedBottlesDeprecation = true
      console.warn(
        'Deprecated endpoint used: GET /api/public/:tenant/bottles. Use /api/public/:tenant/items instead.'
      )
    }

    res.set('Warning', LEGACY_BOTTLES_WARNING)
    const rows = await getLegacyBottlesByTenant(pool, tenant)
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load bottles')
  }
})

router.get('/:tenant/items', async (req, res) => {
  const { tenant } = req.params
  const { category } = req.query
  const activeOnly = req.query.activeOnly !== 'false'

  try {
    const rows = await getItemsByTenant(pool, tenant, {
      category: typeof category === 'string' ? category : undefined,
      activeOnly,
    })
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load items')
  }
})

router.get('/:tenant/categories', async (req, res) => {
  const { tenant } = req.params

  try {
    const rows = await getCategoriesByTenant(pool, tenant)
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load categories')
  }
})

router.get('/:tenant/content', async (req, res) => {
  const { tenant } = req.params

  try {
    const rows = await getTenantContents(pool, tenant)
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load content')
  }
})

router.get('/:tenant/content/:key', async (req, res) => {
  const { tenant, key } = req.params

  try {
    const row = await getTenantContent(pool, tenant, key)
    res.json(row)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load content')
  }
})

router.get('/:tenant/hours', async (req, res) => {
  const { tenant } = req.params

  try {
    const row = await getTenantContent(pool, tenant, 'hours')
    res.json(row)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load hours')
  }
})

router.put('/:tenant/items/replace', async (req, res) => {
  const { tenant } = req.params
  const { items } = req.body || {}

  if (!Array.isArray(items)) {
    return res.status(400).json({ error: 'Request body must contain items[]' })
  }

  try {
    const result = await replaceItemsByTenant(pool, tenant, items)
    return res.json({ ok: true, ...result })
  } catch (err) {
    return handleRouteError(res, err, 'Failed to save items')
  }
})

router.put('/:tenant/content/:key', async (req, res) => {
  const { tenant, key } = req.params

  if (!Object.prototype.hasOwnProperty.call(req.body || {}, 'value')) {
    return res.status(400).json({ error: 'Request body must contain value' })
  }

  try {
    const row = await upsertTenantContent(pool, tenant, key, req.body.value)
    return res.json(row)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to save content')
  }
})

router.put('/:tenant/hours', async (req, res) => {
  const { tenant } = req.params
  const value =
    Object.prototype.hasOwnProperty.call(req.body || {}, 'value')
      ? req.body.value
      : req.body

  try {
    const row = await upsertTenantContent(pool, tenant, 'hours', value)
    return res.json(row)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to save hours')
  }
})

router.delete('/:tenant/items/:itemId', async (req, res) => {
  const { tenant, itemId } = req.params

  try {
    const result = await deleteItemByTenant(pool, tenant, itemId)
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete item')
  }
})

router.delete('/:tenant/content/:key', async (req, res) => {
  const { tenant, key } = req.params

  try {
    const result = await deleteTenantContent(pool, tenant, key)
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete content')
  }
})

router.delete('/:tenant/hours', async (req, res) => {
  const { tenant } = req.params

  try {
    const result = await deleteTenantContent(pool, tenant, 'hours')
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete hours')
  }
})

export default router
