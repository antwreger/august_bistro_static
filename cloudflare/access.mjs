import { assertContentBranch } from './github-content.mjs'
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose'
import { fail, hex } from './validation.mjs'
const resolvers = new Map()
export async function authenticate(request, env, resolver) {
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.TEAM_DOMAIN || '') || !env.ACCESS_AUD || !env.BETA_ADMIN_EMAIL) throw fail(403, 'Access krävs.')
  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token || token.length > 20000) throw fail(403, 'Access krävs.')
  if (!resolver) {
    if (!resolvers.has(env.TEAM_DOMAIN)) resolvers.set(env.TEAM_DOMAIN, createRemoteJWKSet(new URL(env.TEAM_DOMAIN + '/cdn-cgi/access/certs'), { timeoutDuration: 5000 }))
    resolver = resolvers.get(env.TEAM_DOMAIN)
  }
  try {
    const { payload } = await jwtVerify(token, resolver, { issuer: env.TEAM_DOMAIN, audience: env.ACCESS_AUD, algorithms: ['RS256'], requiredClaims: ['exp','sub','email'] })
    if (typeof payload.email !== 'string' || payload.email.toLowerCase() !== env.BETA_ADMIN_EMAIL.toLowerCase()) throw Error('Not allowed')
    return payload
  } catch { throw fail(403, 'Du har inte behörighet till betamiljön.') }
}
const sessionKey = env => {
  if (typeof env.CMS_SESSION_SECRET !== 'string' || env.CMS_SESSION_SECRET.length < 32) throw fail(503, 'CMS-sessionen är inte konfigurerad.')
  return new TextEncoder().encode(env.CMS_SESSION_SECRET)
}
export const sessionCookie = (value, age = 28800) => `__Secure-august_cms=${value}; HttpOnly; Secure; SameSite=Strict; Path=/_cms; Max-Age=${age}`
const csrf = async token => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
export async function createSession(identity, env) {
  const expires = Math.min(identity.exp, Math.floor(Date.now()/1000) + 28800)
  const token = await new SignJWT({ email: identity.email, sid: crypto.randomUUID(), contentBranch: assertContentBranch(env.BETA_CONTENT_BRANCH) }).setProtectedHeader({ alg: 'HS256' }).setIssuer('august-beta-cms').setAudience('cms').setSubject(identity.sub).setIssuedAt().setExpirationTime(expires).sign(sessionKey(env))
  return { cookie: sessionCookie(token), csrfToken: await csrf(token), expiresAt: expires * 1000 }
}
export async function verifySession(request, identity, env, unsafe) {
  const token = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Secure-august_cms=([^;]+)/)?.[1]
  if (!token) throw fail(401, 'Öppna en redigeringssession.')
  let expiresAt
  try {
    const { payload } = await jwtVerify(token, sessionKey(env), { issuer: 'august-beta-cms', audience: 'cms', algorithms: ['HS256'] })
    if (payload.sub !== identity.sub || payload.email !== identity.email ||
        assertContentBranch(payload.contentBranch) !== assertContentBranch(env.BETA_CONTENT_BRANCH)) {
      throw Error('Wrong user or beta workspace')
    }
    expiresAt = Math.min(payload.exp, identity.exp) * 1000
  } catch { throw fail(401, 'Öppna redigeringssessionen igen.') }
  const csrfToken = await csrf(token)
  if (unsafe && request.headers.get('X-CMS-CSRF') !== csrfToken) throw fail(403, 'Ogiltig säkerhetskod. Öppna sessionen igen.')
  return { csrfToken, expiresAt, localOnly: false }
}
