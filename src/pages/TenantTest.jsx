import { useEffect, useState } from 'react'
import Header from '../components/Header'
import MobileNav from '../components/MobileNav'
import Footer from '../components/Footer'

const API_URL = import.meta.env.VITE_API_URL
const DEFAULT_PRIMARY = import.meta.env.VITE_TENANT_SLUG || 'dev_tenant'
const DEFAULT_SECONDARY = 'other_tenant'
const MAX_PREVIEW_ITEMS = 8

function initialResult(slug) {
  return {
    slug,
    categoriesStatus: null,
    itemsStatus: null,
    contentStatus: null,
    categories: [],
    items: [],
    content: [],
    error: '',
  }
}

async function readJsonSafe(response) {
  try {
    return await response.json()
  } catch (_err) {
    return null
  }
}

async function fetchTenantSnapshot(slug) {
  if (!API_URL) {
    return {
      ...initialResult(slug),
      error: 'Missing VITE_API_URL',
    }
  }

  const tenant = (slug || '').trim()
  if (!tenant) {
    return {
      ...initialResult(slug),
      error: 'Missing tenant slug',
    }
  }

  const categoriesUrl = `${API_URL}/api/public/${encodeURIComponent(tenant)}/categories`
  const itemsUrl = `${API_URL}/api/public/${encodeURIComponent(tenant)}/items`
  const contentUrl = `${API_URL}/api/public/${encodeURIComponent(tenant)}/content`

  const [categoriesRes, itemsRes, contentRes] = await Promise.all([
    fetch(categoriesUrl),
    fetch(itemsUrl),
    fetch(contentUrl),
  ])

  const categoriesBody = await readJsonSafe(categoriesRes)
  const itemsBody = await readJsonSafe(itemsRes)
  const contentBody = await readJsonSafe(contentRes)

  const categories = Array.isArray(categoriesBody) ? categoriesBody : []
  const items = Array.isArray(itemsBody) ? itemsBody : []
  const content = Array.isArray(contentBody) ? contentBody : []

  const errorParts = []
  if (!categoriesRes.ok) {
    errorParts.push(`categories: ${categoriesRes.status}`)
  }
  if (!itemsRes.ok) {
    errorParts.push(`items: ${itemsRes.status}`)
  }
  if (!contentRes.ok) {
    errorParts.push(`content: ${contentRes.status}`)
  }

  return {
    slug: tenant,
    categoriesStatus: categoriesRes.status,
    itemsStatus: itemsRes.status,
    contentStatus: contentRes.status,
    categories,
    items,
    content,
    error: errorParts.join(', '),
  }
}

function summarizeContentValue(value) {
  if (Array.isArray(value)) {
    return `array(${value.length})`
  }

  if (value && typeof value === 'object') {
    return `object(${Object.keys(value).length} keys)`
  }

  if (value === null) {
    return 'null'
  }

  return typeof value
}

function TenantCard({ result }) {
  const categoryNames = result.categories
    .slice(0, MAX_PREVIEW_ITEMS)
    .map((row) => row.name)
    .filter(Boolean)
  const itemNames = result.items
    .slice(0, MAX_PREVIEW_ITEMS)
    .map((row) => row.name)
    .filter(Boolean)
  const contentKeys = result.content
    .slice(0, MAX_PREVIEW_ITEMS)
    .map((row) => `${row.key}: ${summarizeContentValue(row.value)}`)
    .filter(Boolean)

  return (
    <div className="manager-card">
      <h3 className="margin-bottom-medium">{result.slug || '(empty slug)'}</h3>

      <p className="text-color-muted margin-bottom-small">
        Categories status: {result.categoriesStatus ?? '-'}
      </p>
      <p className="text-color-muted margin-bottom-small">
        Items status: {result.itemsStatus ?? '-'}
      </p>
      <p className="text-color-muted margin-bottom-small">
        Content status: {result.contentStatus ?? '-'}
      </p>
      {result.error && (
        <p className="text-alert margin-bottom-medium">Error: {result.error}</p>
      )}

      <div className="margin-bottom-large">
        <h4 className="margin-bottom-small">
          Categories ({result.categories.length})
        </h4>
        {categoryNames.length > 0 ? (
          <ul>
            {categoryNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ) : (
          <p className="text-color-muted">No categories available.</p>
        )}
      </div>

      <div className="margin-bottom-large">
        <h4 className="margin-bottom-small">Items ({result.items.length})</h4>
        {itemNames.length > 0 ? (
          <ul>
            {itemNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        ) : (
          <p className="text-color-muted">No item names available.</p>
        )}
      </div>

      <div>
        <h4 className="margin-bottom-small">Content keys ({result.content.length})</h4>
        {contentKeys.length > 0 ? (
          <ul>
            {contentKeys.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="text-color-muted">No content keys available.</p>
        )}
      </div>
    </div>
  )
}

export default function TenantTest() {
  const [primarySlug, setPrimarySlug] = useState(DEFAULT_PRIMARY)
  const [secondarySlug, setSecondarySlug] = useState(DEFAULT_SECONDARY)
  const [primaryResult, setPrimaryResult] = useState(initialResult(primarySlug))
  const [secondaryResult, setSecondaryResult] = useState(
    initialResult(secondarySlug)
  )
  const [loading, setLoading] = useState(false)

  const load = async (first, second) => {
    setLoading(true)
    try {
      const [a, b] = await Promise.all([
        fetchTenantSnapshot(first),
        fetchTenantSnapshot(second),
      ])
      setPrimaryResult(a)
      setSecondaryResult(b)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(primarySlug, secondarySlug)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSubmit = (e) => {
    e.preventDefault()
    void load(primarySlug, secondarySlug)
  }

  return (
    <div className="app-root">
      <Header />
      <MobileNav />

      <section className="findus-section">
        <div className="findus-content">
          <h2>Tenant Isolation Test</h2>
          <p>
            Compares two tenant slugs generically by reading `categories`,
            `items`, and all `content` keys side-by-side from the API.
          </p>

          <form
            onSubmit={handleSubmit}
            className="manager-card margin-top-large margin-bottom-large"
          >
            <div className="grid-form-2">
              <div className="form-group">
                <label className="form-label">Primary Tenant Slug</label>
                <input
                  className="form-control"
                  value={primarySlug}
                  onChange={(e) => setPrimarySlug(e.target.value)}
                  placeholder="dev_tenant"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Secondary Tenant Slug</label>
                <input
                  className="form-control"
                  value={secondarySlug}
                  onChange={(e) => setSecondarySlug(e.target.value)}
                  placeholder="other_tenant"
                />
              </div>
            </div>

            <div className="layout-flex gap-medium-small margin-top-large">
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Loading...' : 'Refresh Comparison'}
              </button>
            </div>
          </form>

          <div className="manager-grid">
            <TenantCard result={primaryResult} />
            <TenantCard result={secondaryResult} />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
