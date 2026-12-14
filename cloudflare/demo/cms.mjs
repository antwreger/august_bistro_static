// /_cms on the demo Worker. Access is already verified; the editor still signs in with password and code.
import { createCmsApi, mediaName } from '../../scripts/cms/supabase-api.mjs'
import { reject } from '../../scripts/cms/supabase-content.mjs'

const types = { png:'image/png', jpg:'image/jpeg', webp:'image/webp' }

export async function cms(request, env) {
  const url = new URL(request.url)
  const headers = new Headers({ 'cache-control':'no-store', 'x-content-type-options':'nosniff',
    'x-robots-tag':'noindex, nofollow', 'cross-origin-resource-policy':'same-origin' })
  try {
    if (request.headers.get('sec-fetch-site') === 'cross-site') reject(403)
    const api = createCmsApi({ base:env.SUPABASE_URL, anon:env.SUPABASE_ANON_KEY, origin:url.origin, secure:true })
    const value = await api({ method:request.method, headers:Object.fromEntries(request.headers), url,
      body:async limit => {
        if (Number(request.headers.get('content-length')) > limit) reject(413)
        const bytes = Buffer.from(await request.arrayBuffer())
        if (bytes.length > limit) reject(413)
        return bytes
      },
    }, { setHeader:(name,value) => headers.set(name,value) })
    const binary = Buffer.isBuffer(value)
    const name = url.pathname.split('/').pop()
    headers.set('content-type', binary && mediaName.test(name) ? types[name.split('.').pop()] : 'application/json')
    return new Response(binary ? value : JSON.stringify(value), { headers })
  } catch (error) {
    const status = error.status || 500
    headers.set('content-type','application/json')
    return new Response(JSON.stringify(status >= 500 ? { error:'Servern kunde inte bekräfta åtgärden.' } :
      { error:error.message, challenge:error.challenge, operationState:'rejected' }), { status, headers })
  }
}
