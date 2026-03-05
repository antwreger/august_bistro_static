import NEWS_DATA from '../data/newsData'
import BOTTLES_DATA from '../data/bottlesData'
import TASTINGS_DATA from '../data/tastingsData'
import MENU_DATA from '../data/foodMenuData'

const API_URL = import.meta.env.VITE_API_URL
const TENANT_SLUG = import.meta.env.VITE_TENANT_SLUG || 'a3d_dev'

const KEYS = {
  NEWS: 'august_news_v1',
  BOTTLES: 'august_bottles_v1',
  TASTINGS: 'august_tastings_v1',
  MENU: 'august_menu_v1',
  HOURS: 'august_hours_v1',
}

const DEFAULT_HOURS = {
  line1: 'Tisdag - Torsdag: 16:00 - 22:00',
  line2: 'Fredag - Lördag: 16:00 - 23:00',
  line3: 'Söndag - Måndag: Stängt',
}

function buildPublicApiUrl(path) {
  if (!API_URL) {
    throw new Error('Missing VITE_API_URL')
  }
  return `${API_URL}/api/public/${TENANT_SLUG}/${path}`
}

// --- fetch helper ---
async function fetchJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

async function putJson(url, payload) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

// Helper: Get or Default
function get(key, defaultData) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return defaultData
    return JSON.parse(raw)
  } catch (err) {
    console.error(`Error loading ${key}`, err)
    return defaultData
  }
}

// Helper: Save
function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    // Dispatch event so other components can react if needed (simple pub/sub)
    window.dispatchEvent(new Event('storage-update-' + key))
  } catch (err) {
    console.error(`Error saving ${key}`, err)
  }
}

function normalizeForCompare(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeForCompare(entry))
  }

  if (value && typeof value === 'object') {
    const sorted = {}
    for (const key of Object.keys(value).sort()) {
      sorted[key] = normalizeForCompare(value[key])
    }
    return sorted
  }

  return value
}

function hasDataMismatch(left, right) {
  return (
    JSON.stringify(normalizeForCompare(left)) !==
    JSON.stringify(normalizeForCompare(right))
  )
}

function normalizeHoursData(value) {
  let lines = []

  if (Array.isArray(value)) {
    lines = value
  } else if (typeof value === 'string') {
    lines = [value]
  } else if (value && typeof value === 'object') {
    if (Array.isArray(value.lines)) {
      lines = value.lines
    } else {
      lines = [
        value.line1,
        value.line2,
        value.line3,
        ...(Array.isArray(value.extraLines) ? value.extraLines : []),
      ]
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

function normalizeArrayData(value, fallback) {
  if (Array.isArray(value)) return value
  return fallback
}

async function fetchContentFromApi(key) {
  return fetchJson(buildPublicApiUrl(`content/${encodeURIComponent(key)}`))
}

async function loadArrayContent({ contentKey, localKey, fallback }) {
  const localData = get(localKey, fallback)

  try {
    const payload = await fetchContentFromApi(contentKey)
    const remoteData = normalizeArrayData(payload?.value, localData)

    if (hasDataMismatch(remoteData, localData)) {
      save(localKey, remoteData)
    }

    return remoteData
  } catch (err) {
    console.warn(`Failed to load ${contentKey} from API`, err)
    return localData
  }
}

async function persistContentToApi(contentKey, value) {
  if (!API_URL) return
  await putJson(buildPublicApiUrl(`content/${encodeURIComponent(contentKey)}`), {
    value,
  })
}

// --- Exports ---

export function getNews() {
  return get(KEYS.NEWS, NEWS_DATA)
}
export async function loadNews() {
  return loadArrayContent({
    contentKey: 'news',
    localKey: KEYS.NEWS,
    fallback: NEWS_DATA,
  })
}
export function saveNews(data) {
  if (!API_URL) {
    save(KEYS.NEWS, data)
    return
  }

  // DB-first persistence, then local cache update.
  void persistContentToApi('news', data)
    .then(() => {
      save(KEYS.NEWS, data)
    })
    .catch((err) => {
      console.warn('Failed to persist news to API', err)
      save(KEYS.NEWS, data)
    })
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
    sort_order: sortOrder,
    metadata,
  }
}

async function persistBottlesToApi(data) {
  if (!API_URL) return

  const whiskeyItems = (data?.whiskey || []).map((item, index) =>
    bottleUiToApiItem(item, 'Whiskey', (index + 1) * 10)
  )
  const rumItems = (data?.rums || []).map((item, index) =>
    bottleUiToApiItem(item, 'Rum', (index + 1) * 10)
  )

  await putJson(buildPublicApiUrl('items/replace'), {
    items: [...whiskeyItems, ...rumItems],
  })
}

async function persistHoursToApi(data) {
  if (!API_URL) return
  const normalized = normalizeHoursData(data)
  const value = {
    line1: normalized.line1,
    line2: normalized.line2,
    line3: normalized.line3,
    extraLines: normalized.extraLines,
    lines: normalized.lines,
  }

  await putJson(buildPublicApiUrl('content/hours'), { value })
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
    console.warn(`Failed to load tenant content (${key})`, err)
    return null
  }
}

export async function getPublicHours() {
  const localHours = normalizeHoursData(getHours())

  try {
    const payload = await fetchJson(buildPublicApiUrl('hours'))
    const normalized = normalizeHoursData(payload?.value)
    if (normalized.lines.length > 0) {
      if (hasDataMismatch(normalized, localHours)) {
        save(KEYS.HOURS, normalized)
      }
      return normalized
    }
  } catch (err) {
    console.warn('Failed to load public hours', err)
  }

  return localHours
}

/**
 * Keeps return shape: { whiskey, rums }
 * so Dryck.jsx doesn't need a refactor tonight.
 */
export async function getBottles() {
  const localData = get(KEYS.BOTTLES, BOTTLES_DATA)

  try {
    const rows = await fetchTenantItemsRaw({ activeOnly: true })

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

    const remoteData = { whiskey, rums }

    if (hasDataMismatch(remoteData, localData)) {
      save(KEYS.BOTTLES, remoteData)
    }

    return remoteData
  } catch (err) {
    console.warn('API failed, falling back to localStorage', err)
    return localData
  }
}

export function saveBottles(data) {
  if (!API_URL) {
    save(KEYS.BOTTLES, data)
    return
  }

  // DB-first persistence, then local cache update.
  void persistBottlesToApi(data)
    .then(() => {
      save(KEYS.BOTTLES, data)
    })
    .catch((err) => {
      console.warn('Failed to persist bottles to API', err)
      save(KEYS.BOTTLES, data)
    })
}

export function getTastings() {
  return get(KEYS.TASTINGS, TASTINGS_DATA)
}
export async function loadTastings() {
  return loadArrayContent({
    contentKey: 'tastings',
    localKey: KEYS.TASTINGS,
    fallback: TASTINGS_DATA,
  })
}
export function saveTastings(data) {
  if (!API_URL) {
    save(KEYS.TASTINGS, data)
    return
  }

  // DB-first persistence, then local cache update.
  void persistContentToApi('tastings', data)
    .then(() => {
      save(KEYS.TASTINGS, data)
    })
    .catch((err) => {
      console.warn('Failed to persist tastings to API', err)
      save(KEYS.TASTINGS, data)
    })
}

export function getMenu() {
  return get(KEYS.MENU, MENU_DATA)
}
export async function loadMenu() {
  return loadArrayContent({
    contentKey: 'menu',
    localKey: KEYS.MENU,
    fallback: MENU_DATA,
  })
}
export function saveMenu(data) {
  if (!API_URL) {
    save(KEYS.MENU, data)
    return
  }

  // DB-first persistence, then local cache update.
  void persistContentToApi('menu', data)
    .then(() => {
      save(KEYS.MENU, data)
    })
    .catch((err) => {
      console.warn('Failed to persist menu to API', err)
      save(KEYS.MENU, data)
    })
}

export function getHours() {
  return get(KEYS.HOURS, DEFAULT_HOURS)
}
export function saveHours(data) {
  if (!API_URL) {
    save(KEYS.HOURS, data)
    return
  }

  // DB-first persistence, then local cache update.
  void persistHoursToApi(data)
    .then(() => {
      save(KEYS.HOURS, data)
    })
    .catch((err) => {
      console.warn('Failed to persist hours to API', err)
      save(KEYS.HOURS, data)
    })
}
