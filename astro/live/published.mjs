// Reads public.august_published with the anonymous key and maps it to the shapes
// the static pages already use. Any doubt about completeness is an error.
import { createPublicCatalogue } from '../../src/utils/publicCatalogue.js'
import { validateSiteDocument } from '../../src/utils/siteContent.js'
import { validatePublicNews } from '../../src/utils/publicNews.js'
import { validatePublicTastings } from '../../src/utils/publicTastings.js'

export const imageName = /^[a-f0-9]{64}\.(png|jpg|webp)$/

const order = (a, b) => (a.body.sort_order ?? -1) - (b.body.sort_order ?? -1) ||
  String(b.body.date).localeCompare(String(a.body.date)) || a.id.localeCompare(b.id)

export function mapPublished(rows) {
  const of = kind => rows.filter(row => row.kind === kind)
  const document = kind => {
    const found = of(kind)
    if (found.length !== 1) throw new Error(`Published ${kind} is missing.`)
    return found[0].body
  }
  const articles = kind => of(kind).sort(order).map(({ id, body }) => ({
    ...body, id, thumbnail: body.thumbnail ? '/images/cms/' + body.thumbnail : '',
  }))
  const hours = document('hours').lines
  return {
    bottles: createPublicCatalogue(of('bottle').map(({ id, body }) => ({ ...body, id, category: body.category_slug }))).items,
    menu: validateSiteDocument('menu', document('menu')),
    contact: validateSiteDocument('contact', document('contact')),
    home: { hours: validateSiteDocument('hours', { line1: hours[0], line2: hours[1], line3: hours[2], extraLines: hours.slice(3) }) },
    news: { schemaVersion: 1, items: validatePublicNews({ schemaVersion: 1, items: articles('news') }) },
    tastings: { schemaVersion: 1, items: validatePublicTastings({ schemaVersion: 1, items: articles('tasting') }) },
  }
}

// One request, so every page is rendered from one consistent database state.
export async function fetchPublished({ url, key, fetcher = fetch }) {
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required.')
  const response = await fetcher(url + '/rest/v1/august_published?select=kind,id,body', {
    headers: { apikey: key, authorization: 'Bearer ' + key, prefer: 'count=exact' },
    redirect: 'manual', signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error('Published content request failed with ' + response.status)
  const rows = await response.json()
  // PostgREST truncates long results without an error status.
  const total = Number(response.headers.get('content-range')?.split('/')[1])
  if (!Array.isArray(rows) || rows.length !== total) throw new Error('Published content is incomplete.')
  return mapPublished(rows)
}
