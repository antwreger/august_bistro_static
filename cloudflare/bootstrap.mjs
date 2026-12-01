// Provisioning endpoint only: no site assets, CMS routes or production bindings.
// ctx.access is supplied by Cloudflare for this Worker without Static Assets.
// Revisit authentication before attaching Static Assets (ctx.access is not
// propagated through their internal router).
export default {
  async fetch(request, env, ctx) {
    const headers = {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    }
    const reply = (text, status) => new Response(request.method === 'HEAD' ? null : text, { status, headers })
    if (!env.ACCESS_AUD || !env.BETA_ADMIN_EMAIL || !ctx?.access) return reply('Access krävs.', 403)
    const audiences = Array.isArray(ctx.access.aud) ? ctx.access.aud : [ctx.access.aud]
    if (!audiences.includes(env.ACCESS_AUD)) return reply('Access krävs.', 403)
    try {
      const identity = await ctx.access.getIdentity()
      if (identity?.email?.toLowerCase() !== env.BETA_ADMIN_EMAIL.toLowerCase()) return reply('Access krävs.', 403)
    } catch {
      return reply('Access krävs.', 403)
    }
    if (!['GET', 'HEAD'].includes(request.method)) return reply('Metoden stöds inte.', 405)
    if (new URL(request.url).pathname !== '/') return reply('Sidan finns inte.', 404)
    return reply('Access fungerar. August Bistro-testmiljön förbereds. Hemsidan och CMS:et är ännu inte driftsatta.', 200)
  },
}
