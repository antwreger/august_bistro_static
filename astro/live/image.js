// Published CMS images from the private bucket. Row-level security only lets the
// anonymous key read images that published news or tastings reference.
import { imageName } from './published.mjs'

export const prerender = false
const types = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }
const empty = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET({ params }) {
  const match = imageName.exec(params.name)
  if (!match) return empty(404)
  const key = process.env.SUPABASE_ANON_KEY
  try {
    const response = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/august-private/${params.name}`, {
      headers: { apikey: key, authorization: 'Bearer ' + key }, redirect: 'manual', signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return empty(response.status >= 500 ? 503 : 404)
    return new Response(await response.arrayBuffer(), { headers: {
      'Content-Type': types[match[1]], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } })
  } catch { return empty(503) }
}
