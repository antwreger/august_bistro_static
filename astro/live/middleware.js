import { defineMiddleware } from 'astro:middleware'
import { fetchPublished } from './published.mjs'
import { DEFAULT_CONTACT } from '../../src/utils/siteContent.js'

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' }

// Static contact details: the database may be exactly what is unavailable.
const unavailable = `<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Tillfälligt otillgänglig | August Bistro</title></head><body><main><h1>Sidan är tillfälligt otillgänglig</h1><p>Försök igen om en liten stund. Du når oss på <a href="tel:${DEFAULT_CONTACT.telephone}">${DEFAULT_CONTACT.phoneDisplay}</a> eller <a href="mailto:${DEFAULT_CONTACT.email}">${DEFAULT_CONTACT.email}</a>.</p></main></body></html>`

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname
  if (path.startsWith('/images/cms/') || path.startsWith('/ab-admin-portal')) return next()
  try {
    context.locals.content ||= await fetchPublished({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY })
    const response = await next()
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value)
    return response
  } catch (error) {
    console.error('Published content unavailable:', error.message)
    return new Response(unavailable, { status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '30' } })
  }
})
