// Demo entry. Cloudflare Access protects the address; the Worker verifies the
// Access token as well, so a missing or misconfigured policy fails closed.
import { handle } from '@astrojs/cloudflare/handler'
import { authenticate } from '../access.mjs'
import { cms } from './cms.mjs'

export default {
  async fetch(request, env, context) {
    try { await authenticate(request, env) } catch {
      return new Response('Åtkomst nekad.', { status: 403, headers: {
        'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
      } })
    }
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/_cms/')) return cms(request, env)
    const response = await handle(request, env, context)
    if (!pathname.startsWith('/ab-admin-portal')) return response
    const admin = new Response(response.body, response)
    admin.headers.set('Content-Security-Policy', "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
    admin.headers.set('Cache-Control', 'no-store')
    admin.headers.set('X-Robots-Tag', 'noindex, nofollow')
    return admin
  },
}
