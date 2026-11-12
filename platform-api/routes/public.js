import express, { Router } from 'express'
import pool from '../db.js'
import {
  normalizeBookingRequest,
  sendBookingNotification,
} from '../helpers/bookings.js'
import {
  isMasterAdminSession,
  requireAdminAuth,
} from '../helpers/adminAuth.js'
import {
  deleteItemByTenant,
  deleteTenantContent,
  getCategoriesByTenant,
  getItemsByTenant,
  getTenantContent,
  getTenantContents,
  requireTenant,
  replaceItemsByTenant,
  saveItemByTenant,
  upsertTenantContent,
} from '../helpers/bottles.js'
import {
  DIRECTADMIN_IMAGE_CONTENT_TYPES,
  uploadDirectAdminImage,
} from '../helpers/directAdminUploads.js'
import { sanitizeNewsValue, sanitizeTastingValue } from '../helpers/sanitizeHtml.js'

const router = Router()
const CMS_IMAGE_UPLOAD_SCOPES = new Set(['news', 'tastings'])
const cmsImageUploadBody = express.raw({
  type: DIRECTADMIN_IMAGE_CONTENT_TYPES,
  limit: process.env.CMS_IMAGE_UPLOAD_BODY_LIMIT || '512kb',
})
const parsedPublicCacheTtlMs = Number(process.env.PUBLIC_CACHE_TTL_MS)
const PUBLIC_CACHE_TTL_MS =
  Number.isFinite(parsedPublicCacheTtlMs) && parsedPublicCacheTtlMs >= 0
    ? parsedPublicCacheTtlMs
    : 10 * 60 * 1000
const PUBLIC_API_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=600'
const parsedPublicApiRateLimitWindowMs = Number(
  process.env.PUBLIC_API_RATE_LIMIT_WINDOW_MS
)
const PUBLIC_API_RATE_LIMIT_WINDOW_MS =
  Number.isFinite(parsedPublicApiRateLimitWindowMs) &&
  parsedPublicApiRateLimitWindowMs > 0
    ? parsedPublicApiRateLimitWindowMs
    : 60000
const parsedPublicApiRateLimitMaxRequests = Number(
  process.env.PUBLIC_API_RATE_LIMIT_MAX_REQUESTS
)
const PUBLIC_API_RATE_LIMIT_MAX_REQUESTS =
  Number.isFinite(parsedPublicApiRateLimitMaxRequests) &&
  parsedPublicApiRateLimitMaxRequests > 0
    ? parsedPublicApiRateLimitMaxRequests
    : 120
const parsedPublicApiLargeListRateLimitMaxRequests = Number(
  process.env.PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS
)
const PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS =
  Number.isFinite(parsedPublicApiLargeListRateLimitMaxRequests) &&
  parsedPublicApiLargeListRateLimitMaxRequests > 0
    ? parsedPublicApiLargeListRateLimitMaxRequests
    : 30
const parsedBookingRateLimitWindowMs = Number(
  process.env.BOOKING_RATE_LIMIT_WINDOW_MS
)
const BOOKING_RATE_LIMIT_WINDOW_MS =
  Number.isFinite(parsedBookingRateLimitWindowMs) &&
  parsedBookingRateLimitWindowMs > 0
    ? parsedBookingRateLimitWindowMs
    : 60000
const parsedBookingRateLimitMaxRequests = Number(
  process.env.BOOKING_RATE_LIMIT_MAX_REQUESTS
)
const BOOKING_RATE_LIMIT_MAX_REQUESTS =
  Number.isFinite(parsedBookingRateLimitMaxRequests) &&
  parsedBookingRateLimitMaxRequests > 0
    ? parsedBookingRateLimitMaxRequests
    : 5

const publicCache = new Map()
const publicCacheLoads = new Map()
const publicCacheGenerations = new Map()
const publicReadRateLimitEntries = new Map()
const bookingRateLimitEntries = new Map()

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

function maskEmail(email) {
  if (typeof email !== 'string') {
    return undefined
  }

  const trimmedEmail = email.trim()
  const atIndex = trimmedEmail.indexOf('@')

  if (!trimmedEmail || atIndex <= 0 || atIndex === trimmedEmail.length - 1) {
    return '[redacted]'
  }

  return `${trimmedEmail.slice(0, 1)}***@${trimmedEmail.slice(atIndex + 1)}`
}

async function loadPublicCachedValue(tenant, cacheKey, loader) {
  await requireTenant(pool, tenant)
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

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown'
}

function getRecentRateLimitEntries(entries, key, windowMs) {
  const windowStart = Date.now() - windowMs
  const timestamps = (entries.get(key) || []).filter(
    (timestamp) => timestamp > windowStart
  )

  entries.set(key, timestamps)
  return timestamps
}

function isLargePublicListRequest(req) {
  return /^\/[^/]+\/items\/?$/.test(req.path)
}

function consumePublicReadQuota(req) {
  const ip = getClientIp(req)
  const now = Date.now()
  const generalKey = `public-read::${ip}`
  const generalEntries = getRecentRateLimitEntries(
    publicReadRateLimitEntries,
    generalKey,
    PUBLIC_API_RATE_LIMIT_WINDOW_MS
  )

  if (generalEntries.length >= PUBLIC_API_RATE_LIMIT_MAX_REQUESTS) {
    return false
  }

  generalEntries.push(now)
  publicReadRateLimitEntries.set(generalKey, generalEntries)

  if (!isLargePublicListRequest(req)) {
    return true
  }

  const largeListKey = `public-read-large-list::${ip}`
  const largeListEntries = getRecentRateLimitEntries(
    publicReadRateLimitEntries,
    largeListKey,
    PUBLIC_API_RATE_LIMIT_WINDOW_MS
  )

  if (largeListEntries.length >= PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS) {
    return false
  }

  largeListEntries.push(now)
  publicReadRateLimitEntries.set(largeListKey, largeListEntries)
  return true
}

function limitPublicReadRequests(req, res, next) {
  if (req.method !== 'GET') {
    return next()
  }

  if (!consumePublicReadQuota(req)) {
    return res.status(429).json({ error: 'Too many public API requests' })
  }

  return next()
}

function sendPublicJson(res, payload) {
  res.set('Cache-Control', PUBLIC_API_CACHE_CONTROL)
  return res.json(payload)
}

function createBookingRateLimitKey(tenant, scope, value) {
  return `${tenant}::${scope}::${value}`
}

function assertBookingRateLimit(req, tenant, booking) {
  const now = Date.now()
  const windowStart = now - BOOKING_RATE_LIMIT_WINDOW_MS
  const rateLimitKeys = [
    createBookingRateLimitKey(tenant, 'ip', getClientIp(req)),
    createBookingRateLimitKey(tenant, 'email', booking.email.toLowerCase()),
  ]

  for (const key of rateLimitKeys) {
    const timestamps = (bookingRateLimitEntries.get(key) || []).filter(
      (timestamp) => timestamp > windowStart
    )

    if (timestamps.length >= BOOKING_RATE_LIMIT_MAX_REQUESTS) {
      bookingRateLimitEntries.set(key, timestamps)
      const err = new Error(
        'Vänta en stund innan du skickar en ny bokningsförfrågan.'
      )
      err.code = 'BOOKING_RATE_LIMITED'
      throw err
    }

    timestamps.push(now)
    bookingRateLimitEntries.set(key, timestamps)
  }
}

function handleRouteError(res, err, defaultMessage) {
  if (err?.code === 'INVALID_ITEM') return res.status(400).json({ error: err.message })
  if (err?.code === 'ITEM_CONFLICT') return res.status(409).json({ error: err.message })
  if (err && err.code === 'INVALID_BOOKING_REQUEST') {
    return res.status(400).json({ error: err.message })
  }

  if (err && err.code === 'BOOKING_RATE_LIMITED') {
    return res.status(429).json({ error: err.message })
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

  if (err && err.code === 'INVALID_IMAGE_UPLOAD_REQUEST') {
    return res.status(400).json({ error: err.message })
  }

  if (err && err.code === 'DIRECTADMIN_UPLOAD_NOT_CONFIGURED') {
    return res.status(503).json({ error: err.message })
  }

  if (err && err.code === 'DIRECTADMIN_UPLOAD_FAILED') {
    return res.status(502).json({ error: err.message })
  }

  console.error(defaultMessage, err)
  return res.status(500).json({ error: defaultMessage })
}

function requireAdminTenantAccess(req, res, next) {
  if (isMasterAdminSession(req.admin)) {
    return next()
  }

  if (
    req.admin?.accountType === 'tenant' &&
    req.admin?.tenantSlug &&
    req.admin.tenantSlug === req.params.tenant
  ) {
    return next()
  }

  return res.status(403).json({ error: 'Tenant admin access denied' })
}

router.use(limitPublicReadRequests)

const PUBLIC_METADATA_KEYS = ['namn', 'alder', 'ålder', 'procent', 'fat', 'rokighet', 'rökighet', 'destilleri', 'serie', 'flaska', 'region', 'land', 'stil', 'importor', 'importör', 'buteljerad', 'buteljerare', 'fritext', 'pris']
function toPublicItem(row) {
  const { id, category_id, category, category_slug, category_sort_order, name, description, price_text, sort_order } = row
  return { id, category_id, category, category_slug, category_sort_order, name, description, price_text, sort_order,
    metadata: Object.fromEntries(PUBLIC_METADATA_KEYS.filter(key => Object.hasOwn(row.metadata || {}, key)).map(key => [key, row.metadata[key]])) }
}

router.get('/:tenant/admin/items', requireAdminAuth, requireAdminTenantAccess, async (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    res.json(await getItemsByTenant(pool, req.params.tenant, {
      category: req.query.category, activeOnly: req.query.activeOnly !== 'false',
    }))
  } catch (err) { handleRouteError(res, err, 'Failed to load inventory') }
})

router.get('/:tenant/items', async (req, res) => {
  const { tenant } = req.params
  const { category } = req.query
  const activeOnly = true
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
    sendPublicJson(res, rows.filter(row => row.is_active !== false).map(toPublicItem))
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
    sendPublicJson(res, rows)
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
    sendPublicJson(res, rows)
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
    sendPublicJson(res, row)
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
    sendPublicJson(res, row)
  } catch (err) {
    handleRouteError(res, err, 'Failed to load hours')
  }
})

router.post('/:tenant/bookings', async (req, res) => {
  const { tenant } = req.params

  try {
    console.log('Booking request received', {
      tenant,
      bookingType: req.body?.booking_type,
      email: maskEmail(req.body?.email),
      date: req.body?.date,
      time: req.body?.time,
    })
    await requireTenant(pool, tenant)
    const booking = normalizeBookingRequest(req.body)
    assertBookingRateLimit(req, tenant, booking)
    const result = await sendBookingNotification({ booking })
    console.log('Booking notification sent', {
      tenant,
      messageId: result?.id || null,
    })
    return res.status(202).json({ ok: true })
  } catch (err) {
    console.error('Booking notification failed', {
      tenant,
      error: err?.message || err,
      code: err?.code,
      response: err?.response,
      responseCode: err?.responseCode,
      command: err?.command,
    })
    return handleRouteError(res, err, 'Failed to send booking notification')
  }
})

router.post(
  '/:tenant/images/:scope',
  requireAdminAuth,
  requireAdminTenantAccess,
  cmsImageUploadBody,
  async (req, res) => {
    const { tenant, scope } = req.params

    if (!CMS_IMAGE_UPLOAD_SCOPES.has(scope)) {
      return res.status(400).json({ error: 'Unsupported image upload scope' })
    }

    try {
      const tenantRow = await requireTenant(pool, tenant)
      const result = await uploadDirectAdminImage({
        tenantId: tenantRow.id,
        scope,
        buffer: req.body,
        contentType: req.headers['content-type'],
      })

      return res.status(201).json({
        url: result.url,
        mimeType: result.mimeType,
        byteSize: result.byteSize,
      })
    } catch (err) {
      return handleRouteError(res, err, 'Failed to upload image')
    }
  }
)

// Old browser bundles must refresh instead of replacing a whole catalogue.
router.put('/:tenant/items/replace', requireAdminAuth, requireAdminTenantAccess, (_req, res) => {
  res.status(409).json({ error: 'Uppdatera sidan för att använda den nya flaskredigeraren.' })
})

router.put('/:tenant/items/:itemId', requireAdminAuth, requireAdminTenantAccess, async (req, res) => {
  try {
    const result = await saveItemByTenant(pool, req.params.tenant, req.params.itemId, req.body)
    invalidateTenantPublicCache(req.params.tenant, ['items', 'categories'])
    res.json(result)
  } catch (error) {
    handleRouteError(res, error, 'Kunde inte spara flaskan.')
  }
})

router.put(
  '/:tenant/content/:key',
  requireAdminAuth,
  requireAdminTenantAccess,
  async (req, res) => {
    const { tenant, key } = req.params

    if (!Object.prototype.hasOwnProperty.call(req.body || {}, 'value')) {
      return res.status(400).json({ error: 'Request body must contain value' })
    }

    if (key === 'menu' && (!Array.isArray(req.body.value) || !req.body.value.every(section =>
      section && typeof section.title === 'string' && Array.isArray(section.items) &&
      section.items.every(item => item && typeof item.name === 'string' &&
        (item.price == null || ['string', 'number'].includes(typeof item.price)) &&
        (item.ingredients == null || typeof item.ingredients === 'string') &&
        (item.addons == null || (Array.isArray(item.addons) && item.addons.every(addon => typeof addon === 'string'))))))) {
      return res.status(400).json({ error: 'Invalid menu structure' })
    }
    try {
      const sanitizedValue =
        key === 'news' ? sanitizeNewsValue(req.body.value) :
        key === 'tastings' ? sanitizeTastingValue(req.body.value) : req.body.value
      const row = await upsertTenantContent(pool, tenant, key, sanitizedValue)
      invalidateTenantPublicCache(
        tenant,
        key === 'hours' ? ['content', 'hours'] : ['content']
      )
      return res.json(row)
    } catch (err) {
      return handleRouteError(res, err, 'Failed to save content')
    }
  }
)

router.put(
  '/:tenant/hours',
  requireAdminAuth,
  requireAdminTenantAccess,
  async (req, res) => {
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
  }
)

router.delete(
  '/:tenant/items/:itemId',
  requireAdminAuth,
  requireAdminTenantAccess,
  async (req, res) => {
    const { tenant, itemId } = req.params

    try {
      const result = await deleteItemByTenant(pool, tenant, itemId)
      invalidateTenantPublicCache(tenant, ['items', 'categories'])
      return res.json(result)
    } catch (err) {
      return handleRouteError(res, err, 'Failed to delete item')
    }
  }
)

router.delete(
  '/:tenant/content/:key',
  requireAdminAuth,
  requireAdminTenantAccess,
  async (req, res) => {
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
  }
)

router.delete(
  '/:tenant/hours',
  requireAdminAuth,
  requireAdminTenantAccess,
  async (req, res) => {
    const { tenant } = req.params

    try {
      const result = await deleteTenantContent(pool, tenant, 'hours')
      invalidateTenantPublicCache(tenant, ['content', 'hours'])
      return res.json(result)
    } catch (err) {
      return handleRouteError(res, err, 'Failed to delete hours')
    }
  }
)

export default router
