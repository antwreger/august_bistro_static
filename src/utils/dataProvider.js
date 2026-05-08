const API_URL = import.meta.env.VITE_API_URL
const TENANT_SLUG = import.meta.env.VITE_TENANT_SLUG || 'a3d_dev'
const ADMIN_TOKEN_STORAGE_KEY = 'adminToken'
import { sanitizeNewsItems } from './sanitizeHtml'

function getApiBaseUrl() {
  if (!API_URL) {
    throw new Error('Missing VITE_API_URL')
  }

  let parsedUrl

  try {
    parsedUrl = new URL(API_URL)
  } catch {
    throw new Error('Invalid VITE_API_URL')
  }

  const normalizedPathname = parsedUrl.pathname.replace(/\/$/, '')
  return `${parsedUrl.origin}${normalizedPathname}`
}

function isAllowedInsecureLocalOrigin(url) {
  return (
    import.meta.env.DEV &&
    ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
  )
}

function assertSecureRequestOrigin(url) {
  let parsedUrl

  try {
    parsedUrl = new URL(url)
  } catch {
    throw new Error('Invalid API request URL')
  }

  if (
    parsedUrl.protocol !== 'https:' &&
    !isAllowedInsecureLocalOrigin(parsedUrl)
  ) {
    throw new Error('Admin-authenticated requests require an HTTPS VITE_API_URL')
  }
}

function buildPublicApiUrl(path) {
  return `${getApiBaseUrl()}/api/public/${TENANT_SLUG}/${path}`
}

function buildAdminApiUrl(path) {
  const adminUrl = `${getApiBaseUrl()}/api/admin/${path}`
  assertSecureRequestOrigin(adminUrl)
  return adminUrl
}

export function getAdminAuthToken() {
  return sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || ''
}

export function clearAdminAuthToken() {
  sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY)
}

function setAdminAuthToken(token) {
  sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token)
}

function buildRequestHeaders(headers = {}, options = {}) {
  const requestHeaders = { ...headers }

  if (options.adminAuth) {
    const token = getAdminAuthToken()

    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`
    }
  }

  return requestHeaders
}

function handleUnauthorizedResponse(res) {
  if (res.status === 401) {
    clearAdminAuthToken()
  }
}

// --- fetch helper ---
async function getJson(url, options = {}) {
  if (options.adminAuth) {
    assertSecureRequestOrigin(url)
  }

  const res = await fetch(url, {
    headers: buildRequestHeaders({}, options),
  })

  if (!res.ok) {
    handleUnauthorizedResponse(res)
    let message = `API error ${res.status}`

    try {
      const errorBody = await res.json()
      if (typeof errorBody?.error === 'string' && errorBody.error.trim()) {
        message = errorBody.error
      }
    } catch {
      // Keep the fallback status-based message.
    }

    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.json()
}

async function fetchJson(url) {
  return getJson(url)
}

async function putJson(url, payload, options = {}) {
  if (options.adminAuth) {
    assertSecureRequestOrigin(url)
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: buildRequestHeaders(
      {
        'Content-Type': 'application/json',
      },
      options
    ),
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    handleUnauthorizedResponse(res)
    const err = new Error(`API error ${res.status}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

async function postJson(url, payload, options = {}) {
  if (options.adminAuth) {
    assertSecureRequestOrigin(url)
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: buildRequestHeaders(
      {
        'Content-Type': 'application/json',
      },
      options
    ),
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    handleUnauthorizedResponse(res)
    let message = `API error ${res.status}`

    try {
      const errorBody = await res.json()
      if (typeof errorBody?.error === 'string' && errorBody.error.trim()) {
        message = errorBody.error
      }
    } catch {
      // Keep the fallback status-based message.
    }

    const err = new Error(message)
    err.status = res.status
    throw err
  }
  return res.json()
}

async function postBinary(url, blob, options = {}) {
  if (options.adminAuth) {
    assertSecureRequestOrigin(url)
  }

  const contentType =
    typeof blob?.type === 'string' && blob.type.trim()
      ? blob.type
      : 'application/octet-stream'
  const res = await fetch(url, {
    method: 'POST',
    headers: buildRequestHeaders(
      {
        'Content-Type': contentType,
      },
      options
    ),
    body: blob,
  })

  if (!res.ok) {
    handleUnauthorizedResponse(res)
    let message = `API error ${res.status}`

    try {
      const errorBody = await res.json()
      if (typeof errorBody?.error === 'string' && errorBody.error.trim()) {
        message = errorBody.error
      }
    } catch {
      // Keep the fallback status-based message.
    }

    const err = new Error(message)
    err.status = res.status
    throw err
  }

  return res.json()
}

async function deleteJson(url, options = {}) {
  if (options.adminAuth) {
    assertSecureRequestOrigin(url)
  }

  const res = await fetch(url, {
    method: 'DELETE',
    headers: buildRequestHeaders({}, options),
  })
  if (!res.ok) {
    handleUnauthorizedResponse(res)
    const err = new Error(`API error ${res.status}`)
    err.status = res.status
    throw err
  }
  return res.json()
}

function createEmptyHours() {
  return {
    line1: '',
    line2: '',
    line3: '',
    extraLines: [],
    lines: [],
  }
}

function tryParseJsonString(value) {
  if (typeof value !== 'string') {
    return undefined
  }

  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}

function normalizeHoursData(value) {
  const parsedJson = tryParseJsonString(value)
  if (parsedJson !== undefined) {
    return normalizeHoursData(parsedJson)
  }

  let lines = []

  if (Array.isArray(value)) {
    lines = value
  } else if (typeof value === 'string') {
    lines = [value]
  } else if (value && typeof value === 'object') {
    const hasExplicitLineFields =
      Object.prototype.hasOwnProperty.call(value, 'line1') ||
      Object.prototype.hasOwnProperty.call(value, 'line2') ||
      Object.prototype.hasOwnProperty.call(value, 'line3') ||
      Object.prototype.hasOwnProperty.call(value, 'extraLines')

    if (hasExplicitLineFields) {
      lines = [
        value.line1,
        value.line2,
        value.line3,
        ...(Array.isArray(value.extraLines) ? value.extraLines : []),
      ]
    } else if (Array.isArray(value.lines)) {
      lines = value.lines
    }
  }

  const cleaned = lines
    .map((line) => (line || '').toString().trim())
    .filter(Boolean)

  return {
    line1: cleaned[0] || '',
    line2: cleaned[1] || '',
    line3: cleaned[2] || '',
    extraLines: cleaned.slice(3),
    lines: cleaned,
  }
}

function normalizeArrayData(value) {
  if (Array.isArray(value)) return value

  const parsedJson = tryParseJsonString(value)
  if (parsedJson !== undefined) {
    return Array.isArray(parsedJson) ? parsedJson : []
  }

  return []
}

async function fetchContentFromApi(key) {
  return fetchJson(buildPublicApiUrl(`content/${encodeURIComponent(key)}`))
}

async function loadArrayContent(contentKey) {
  try {
    const payload = await fetchContentFromApi(contentKey)
    return normalizeArrayData(payload?.value)
  } catch (err) {
    if (err?.status === 404) {
      return []
    }
    throw err
  }
}

async function persistContentToApi(contentKey, value) {
  await putJson(
    buildPublicApiUrl(`content/${encodeURIComponent(contentKey)}`),
    {
      value,
    },
    { adminAuth: true }
  )
}

// --- Exports ---

export function getNews() {
  return []
}
export async function loadNews() {
  return sanitizeNewsItems(await loadArrayContent('news'))
}
export async function saveNews(data) {
  const sanitizedData = sanitizeNewsItems(data)
  await persistContentToApi('news', sanitizedData)
  return sanitizedData
}

export async function submitBookingRequest(data) {
  return postJson(buildPublicApiUrl('bookings'), data)
}

export async function uploadCmsImage(blob, scope) {
  if (!(blob instanceof Blob)) {
    throw new Error('CMS image upload requires an optimized image blob')
  }

  const payload = await postBinary(
    buildPublicApiUrl(`images/${encodeURIComponent(scope)}`),
    blob,
    { adminAuth: true }
  )

  if (!payload?.url) {
    throw new Error('CMS image upload response did not include a URL')
  }

  return payload.url
}

export async function loginAdmin(username, password) {
  const payload = await postJson(buildAdminApiUrl('login'), {
    username,
    password,
  })

  if (!payload?.token) {
    throw new Error('Admin login response did not include a token')
  }

  setAdminAuthToken(payload.token)
  return payload
}

export async function getAdminProfile() {
  return getJson(buildAdminApiUrl('profile'), { adminAuth: true })
}

export async function updateAdminProfile(username) {
  const payload = await putJson(
    buildAdminApiUrl('profile'),
    { username },
    { adminAuth: true }
  )

  if (payload?.token) {
    setAdminAuthToken(payload.token)
  }

  return payload
}

export async function updateAdminPassword(currentPassword, newPassword) {
  const payload = await putJson(
    buildAdminApiUrl('profile/password'),
    {
      currentPassword,
      newPassword,
    },
    { adminAuth: true }
  )

  if (payload?.token) {
    setAdminAuthToken(payload.token)
  }

  return payload
}

export async function resetAdminPassword() {
  const payload = await postJson(
    buildAdminApiUrl('profile/password'),
    {},
    { adminAuth: true }
  )

  if (!payload?.generatedPassword) {
    throw new Error('Admin password reset response did not include a password')
  }

  if (payload?.token) {
    setAdminAuthToken(payload.token)
  }

  return payload
}

/**
 * Generic API item -> current UI "bottle" shape.
 * We keep the UI stable TODAY.
 */
function apiItemToBottleUi(row) {
  const meta = row.metadata || {}

  // Accept either Swedish keys (ålder) or ascii keys (alder) just in case
  const alder = meta['ålder'] ?? meta.alder ?? ''
  const rokighet = meta['rökighet'] ?? meta.rokighet ?? ''
  const importor = meta['importör'] ?? meta.importor ?? ''
  const priceRaw = row.price_text ?? meta.pris ?? 0
  const parsedPrice = Number(priceRaw)

  return {
    id: row.id,
    isActive: row.is_active !== false,
    namn: row.name ?? meta.namn ?? '',
    ålder: alder,
    procent: meta.procent ?? '',
    fat: meta.fat ?? '',
    rökighet: rokighet,
    destilleri: meta.destilleri ?? '',
    region: meta.region ?? '',
    land: meta.land ?? '',
    stil: meta.stil ?? '',
    importör: importor,
    buteljerare: meta.buteljerare ?? '',
    fritext: meta.fritext ?? '',
    pris: Number.isFinite(parsedPrice) ? parsedPrice : 0,
  }
}

function bottleUiToApiItem(item, category, sortOrder) {
  const priceRaw =
    item?.pris !== undefined && item?.pris !== null && item?.pris !== ''
      ? item.pris
      : ''

  const metadata = {
    namn: item?.namn || '',
    alder: item?.ålder || item?.alder || '',
    procent: item?.procent || '',
    fat: item?.fat || '',
    rokighet: item?.rökighet || item?.rokighet || '',
    destilleri: item?.destilleri || '',
    region: item?.region || '',
    land: item?.land || '',
    stil: item?.stil || '',
    importor: item?.importör || item?.importor || '',
    buteljerare: item?.buteljerare || '',
    fritext: item?.fritext || '',
    pris: priceRaw.toString(),
  }

  return {
    category,
    name: item?.namn || '',
    description: item?.fritext || '',
    price_text: priceRaw.toString(),
    is_active: item?.isActive !== false,
    sort_order: sortOrder,
    metadata,
  }
}

async function persistBottlesToApi(data) {
  const whiskeyItems = (data?.whiskey || []).map((item, index) =>
    bottleUiToApiItem(item, 'whiskey', (index + 1) * 10)
  )
  const rumItems = (data?.rums || []).map((item, index) =>
    bottleUiToApiItem(item, 'rum', (index + 1) * 10)
  )

  await putJson(
    buildPublicApiUrl('items/replace'),
    {
      items: [...whiskeyItems, ...rumItems],
    },
    { adminAuth: true }
  )
}

async function persistHoursToApi(data) {
  const normalized = normalizeHoursData(data)
  const value = {
    line1: normalized.line1,
    line2: normalized.line2,
    line3: normalized.line3,
    extraLines: normalized.extraLines,
    lines: normalized.lines,
  }

  await putJson(
    buildPublicApiUrl('content/hours'),
    { value },
    { adminAuth: true }
  )
}

async function fetchTenantItemsRaw(options = {}) {
  const params = new URLSearchParams()

  if (typeof options.category === 'string' && options.category.trim()) {
    params.set('category', options.category.trim())
  }

  if (options.activeOnly === false) {
    params.set('activeOnly', 'false')
  }

  const suffix = params.toString()
  const endpoint = suffix ? `items?${suffix}` : 'items'
  return fetchJson(buildPublicApiUrl(endpoint))
}

export async function getTenantItems(options = {}) {
  try {
    const rows = await fetchTenantItemsRaw(options)
    return Array.isArray(rows) ? rows : []
  } catch (err) {
    console.warn('Failed to load tenant items', err)
    return []
  }
}

export async function deleteTenantItem(itemId) {
  return deleteJson(buildPublicApiUrl(`items/${encodeURIComponent(itemId)}`), {
    adminAuth: true,
  })
}

export async function getTenantCategories() {
  try {
    const rows = await fetchJson(buildPublicApiUrl('categories'))
    return Array.isArray(rows) ? rows : []
  } catch (err) {
    console.warn('Failed to load tenant categories', err)
    return []
  }
}

export async function getTenantContent(key) {
  try {
    const payload = await fetchJson(
      buildPublicApiUrl(`content/${encodeURIComponent(key)}`)
    )
    return payload?.value ?? null
  } catch (err) {
    if (err?.status === 404) {
      return null
    }
    console.warn(`Failed to load tenant content (${key})`, err)
    return null
  }
}

export async function getPublicHours() {
  try {
    const payload = await fetchJson(buildPublicApiUrl('hours'))
    const normalized = normalizeHoursData(payload?.value)
    return normalized
  } catch (err) {
    if (err?.status === 404) {
      return createEmptyHours()
    }
    throw err
  }
}

/**
 * Keeps return shape: { whiskey, rums }
 * so Dryck.jsx doesn't need a refactor tonight.
 */
export async function getBottles(options = {}) {
  const rows = await fetchTenantItemsRaw({
    activeOnly: options.activeOnly ?? true,
  })

  const whiskey = []
  const rums = []

  for (const raw of rows) {
    const item = apiItemToBottleUi(raw)
    const c = (raw.category || raw.category_slug || '')
      .toString()
      .trim()
      .toLowerCase()

    if (c === 'whiskey' || c === 'whisky') {
      whiskey.push(item)
    } else if (c === 'rum' || c === 'rom' || c === 'rums') {
      rums.push(item)
    }
  }

  return { whiskey, rums }
}

export async function saveBottles(data) {
  await persistBottlesToApi(data)
  return data
}

export function getTastings() {
  return []
}
export async function loadTastings() {
  return loadArrayContent('tastings')
}
export async function saveTastings(data) {
  await persistContentToApi('tastings', data)
  return data
}

export function getMenu() {
  return []
}
export async function loadMenu() {
  return loadArrayContent('menu')
}
export async function saveMenu(data) {
  await persistContentToApi('menu', data)
  return data
}

export function getHours() {
  return createEmptyHours()
}
export async function saveHours(data) {
  await persistHoursToApi(data)
  return data
}
