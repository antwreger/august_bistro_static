import { Router } from 'express'
import pool from '../db.js'
import {
  getCategoriesByTenant,
  getItemsByTenant,
  getLegacyBottlesByTenant,
  getTenantContent,
} from '../helpers/bottles.js'

const router = Router()
const LEGACY_BOTTLES_WARNING =
  '299 - "GET /api/public/:tenant/bottles is deprecated; use /api/public/:tenant/items"'

let hasLoggedBottlesDeprecation = false

function handleRouteError(res, err, defaultMessage) {
  if (err && err.code === 'TENANT_NOT_FOUND') {
    return res.status(404).json({ error: `Tenant "${err.tenantSlug}" not found` })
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

export default router
