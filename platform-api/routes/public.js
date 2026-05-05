import { Router } from 'express'
import pool from '../db.js'
import {
  normalizeBookingRequest,
  sendBookingNotification,
} from '../helpers/bookings.js'
import {
  deleteItemByTenant,
  deleteTenantContent,
  getCategoriesByTenant,
  getItemsByTenant,
  getLegacyBottlesByTenant,
  getTenantContent,
  getTenantContents,
  requireTenant,
  replaceItemsByTenant,
  upsertTenantContent,
} from '../helpers/bottles.js'

const router = Router()
const LEGACY_BOTTLES_WARNING =
  '299 - "GET /api/public/:tenant/bottles is deprecated; use /api/public/:tenant/items"'
const parsedPublicCacheTtlMs = Number(process.env.PUBLIC_CACHE_TTL_MS)
const PUBLIC_CACHE_TTL_MS =
  Number.isFinite(parsedPublicCacheTtlMs) && parsedPublicCacheTtlMs >= 0
    ? parsedPublicCacheTtlMs
    : 30000

let hasLoggedBottlesDeprecation = false
const publicCache = new Map()
const publicCacheLoads = new Map()
const publicCacheGenerations = new Map()

function isPublicCacheEnabled() {
  return PUBLIC_CACHE_TTL_MS > 0
}

function buildPublicCacheKey(tenant, scope, variant = '') {
  return variant ? `${tenant}::${scope}::${variant}` : `${tenant}::${scope}`
}

function getTenantCacheGeneration(tenant) {
  return publicCacheGenerations.get(tenant) || 0
}

function getPublicCacheEntry(cacheKey, generation) {
  const entry = publicCache.get(cacheKey)

  if (!entry) {
    return null
  }

  if (entry.generation !== generation || entry.expiresAt <= Date.now()) {
    publicCache.delete(cacheKey)
    return null
  }

  return entry
}

async function loadPublicCachedValue(tenant, cacheKey, loader) {
  if (!isPublicCacheEnabled()) {
    return loader()
  }

  const generation = getTenantCacheGeneration(tenant)
  const cachedEntry = getPublicCacheEntry(cacheKey, generation)

  if (cachedEntry) {
    return cachedEntry.value
  }

  const pendingLoad = publicCacheLoads.get(cacheKey)
  if (pendingLoad && pendingLoad.generation === generation) {
    return pendingLoad.promise
  }

  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      if (getTenantCacheGeneration(tenant) === generation) {
        publicCache.set(cacheKey, {
          value,
          generation,
          expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
        })
      }

      return value
    })
    .finally(() => {
      const currentLoad = publicCacheLoads.get(cacheKey)
      if (currentLoad?.promise === promise) {
        publicCacheLoads.delete(cacheKey)
      }
    })

  publicCacheLoads.set(cacheKey, {
    generation,
    promise,
  })

  return promise
}

function invalidateTenantPublicCache(tenant, scopes = []) {
  const nextGeneration = getTenantCacheGeneration(tenant) + 1
  publicCacheGenerations.set(tenant, nextGeneration)

  if (!isPublicCacheEnabled()) {
    return
  }

  const tenantPrefix = `${tenant}::`
  const scopePrefixes = scopes.map((scope) => `${tenant}::${scope}`)

  for (const cacheKey of publicCache.keys()) {
    if (!cacheKey.startsWith(tenantPrefix)) {
      continue
    }

    if (
      scopePrefixes.length === 0 ||
      scopePrefixes.some((prefix) => cacheKey.startsWith(prefix))
    ) {
      publicCache.delete(cacheKey)
    }
  }

  for (const cacheKey of publicCacheLoads.keys()) {
    if (!cacheKey.startsWith(tenantPrefix)) {
      continue
    }

    if (
      scopePrefixes.length === 0 ||
      scopePrefixes.some((prefix) => cacheKey.startsWith(prefix))
    ) {
      publicCacheLoads.delete(cacheKey)
    }
  }
}

function handleRouteError(res, err, defaultMessage) {
  if (err && err.code === 'INVALID_BOOKING_REQUEST') {
    return res.status(400).json({ error: err.message })
  }

  if (err && err.code === 'BOOKING_EMAIL_NOT_CONFIGURED') {
    return res.status(503).json({ error: 'Booking email is not configured' })
  }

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
    const rows = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'bottles', 'activeOnly=true'),
      () => getLegacyBottlesByTenant(pool, tenant)
    )
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load bottles')
  }
})

router.get('/:tenant/items', async (req, res) => {
  const { tenant } = req.params
  const { category } = req.query
  const activeOnly = req.query.activeOnly !== 'false'
  const variant = new URLSearchParams({
    activeOnly: activeOnly ? 'true' : 'false',
  })

  if (typeof category === 'string' && category.trim()) {
    variant.set('category', category.trim())
  }

  try {
    const rows = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'items', variant.toString()),
      () =>
        getItemsByTenant(pool, tenant, {
          category: typeof category === 'string' ? category : undefined,
          activeOnly,
        })
    )
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load items')
  }
})

router.get('/:tenant/categories', async (req, res) => {
  const { tenant } = req.params

  try {
    const rows = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'categories'),
      () => getCategoriesByTenant(pool, tenant)
    )
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load categories')
  }
})

router.get('/:tenant/content', async (req, res) => {
  const { tenant } = req.params

  try {
    const rows = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'content'),
      () => getTenantContents(pool, tenant)
    )
    res.json(rows)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load content')
  }
})

router.get('/:tenant/content/:key', async (req, res) => {
  const { tenant, key } = req.params

  try {
    const row = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'content', `key=${encodeURIComponent(key)}`),
      () => getTenantContent(pool, tenant, key)
    )
    res.json(row)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load content')
  }
})

router.get('/:tenant/hours', async (req, res) => {
  const { tenant } = req.params

  try {
    const row = await loadPublicCachedValue(
      tenant,
      buildPublicCacheKey(tenant, 'hours'),
      () => getTenantContent(pool, tenant, 'hours')
    )
    res.json(row)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load hours')
  }
})

router.post('/:tenant/bookings', async (req, res) => {
  const { tenant } = req.params

  try {
    await requireTenant(pool, tenant)
    const booking = normalizeBookingRequest(req.body)
    await sendBookingNotification({ tenant, booking })
    return res.status(202).json({ ok: true })
  } catch (err) {
    return handleRouteError(res, err, 'Failed to send booking notification')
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
    invalidateTenantPublicCache(tenant, ['items', 'bottles', 'categories'])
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
    invalidateTenantPublicCache(
      tenant,
      key === 'hours' ? ['content', 'hours'] : ['content']
    )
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
    invalidateTenantPublicCache(tenant, ['content', 'hours'])
    return res.json(row)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to save hours')
  }
})

router.delete('/:tenant/items/:itemId', async (req, res) => {
  const { tenant, itemId } = req.params

  try {
    const result = await deleteItemByTenant(pool, tenant, itemId)
    invalidateTenantPublicCache(tenant, ['items', 'bottles', 'categories'])
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete item')
  }
})

router.delete('/:tenant/content/:key', async (req, res) => {
  const { tenant, key } = req.params

  try {
    const result = await deleteTenantContent(pool, tenant, key)
    invalidateTenantPublicCache(
      tenant,
      key === 'hours' ? ['content', 'hours'] : ['content']
    )
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete content')
  }
})

router.delete('/:tenant/hours', async (req, res) => {
  const { tenant } = req.params

  try {
    const result = await deleteTenantContent(pool, tenant, 'hours')
    invalidateTenantPublicCache(tenant, ['content', 'hours'])
    return res.json(result)
  } catch (err) {
    return handleRouteError(res, err, 'Failed to delete hours')
  }
})

export default router
