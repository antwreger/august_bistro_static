import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createWorker } from '../../cloudflare/worker.mjs'
import { authenticate } from '../../cloudflare/access.mjs'
import { HostedStore } from '../../cloudflare/content-store.mjs'
import { fingerprint } from '../../cloudflare/validation.mjs'
import { fixture } from './github-fixture.mjs'

export const bottleId = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
export const bottle = n => ({
  id: bottleId(n), name: `QA Dryck ${n}`, category: n % 6 === 0 ? 'rum' : 'whiskey',
  price_text: '25', is_active: n % 13 !== 0, metadata: { lagerantal: n % 9 },
})
export const article = (id, fields = {}) => ({
  id, title: `QA ${id}`, date: '2026-12-01', excerpt: 'Syntetisk ingress', thumbnail: '',
  ...fields,
})

const env = {
  TEAM_DOMAIN: 'https://stage1-fixture.cloudflareaccess.com', ACCESS_AUD: 'stage1',
  BETA_ADMIN_EMAIL: 'owner@example.test', CMS_SESSION_SECRET: 'stage1-test-only-not-a-real-secret',
}
const keys = await generateKeyPair('RS256')
const resolver = createLocalJWKSet({ keys: [{ ...await exportJWK(keys.publicKey), kid: 'qa' }] })
const token = email => new SignJWT({ email }).setProtectedHeader({ alg: 'RS256', kid: 'qa' })
  .setSubject(email).setIssuer(env.TEAM_DOMAIN).setAudience(env.ACCESS_AUD)
  .setExpirationTime('1h').sign(keys.privateKey)

export async function stage({ size = 183, latencyMs = 0, origin = 'https://cms.example.test' } = {}) {
  const f = fixture('dashboard-test')
  const rows = Array.from({ length: size }, (_, i) => bottle(i + 1))
  for (const row of rows) f.state.setFile(`bottles/${row.id}.json`, row)
  f.state.setFile('catalogue.json', {
    schemaVersion: 2, items: rows.map(row => ({ ...row, revision: f.files().get(`bottles/${row.id}.json`) })),
  })
  f.state.setFile('deleted.json', { items: [] })
  const documents = {
    menu: { sections: Array.from({ length: 3 }, (_, i) => ({
      id: `section-${i}`, title: `QA Meny ${i}`, items: Array.from({ length: 5 }, (_, j) => ({
        id: `dish-${i}-${j}`, name: `QA Rätt ${i}-${j}`, price: '99',
      })),
    })) },
    hours: { line1: 'Måndag 10–20', line2: '', line3: '', extraLines: [], lines: ['Måndag 10–20'] },
    contact: { street: 'Testgatan 1', postalCode: '123 45', city: 'Teststad',
      telephone: '+4612345678', phoneDisplay: '0123-45678', email: 'qa@example.test' },
    news: { items: [article('news-a', { content: '<p>QA</p>' }), article('news-b', { content: '<p>QA</p>' })] },
    tastings: { items: [article('tasting-a', { details: '<p>QA</p>', time: '18:00', price: 99, spots: 6 })] },
  }
  for (const [key, value] of Object.entries(documents)) f.state.setFile(`content/${key}.json`, value)
  const published = await f.client.snapshot()
  const config = {
    ...env, BETA_ORIGIN: origin, PUBLISHED_CONTENT_FINGERPRINT: await fingerprint(published),
    PUBLISHED_CONTENT_COMMIT: published.commit, ASSETS: { fetch: () => new Response(null, { status: 404 }) },
  }
  const jwt = await token(env.BETA_ADMIN_EMAIL)
  const traces = []
  const scope = new AsyncLocalStorage()
  const controls = { before: null, after: null }
  const fetcher = f.client.fetcher
  f.client.fetcher = async (url, options) => {
    const route = new URL(url).pathname.replace('/repos/example/august-content-beta', '') || '/'
    const start = performance.now()
    let status
    try {
      if (latencyMs) await new Promise(resolve => setTimeout(resolve, latencyMs))
      const context = { route, method: options.method, signal: options.signal }
      const response = await controls.before?.(context) ?? await fetcher(url, options)
      await controls.after?.(context, response)
      status = response.status
      return response
    } finally { scope.getStore()?.github.push({ route, method: options.method, status, ms: performance.now() - start }) }
  }
  const app = createWorker({
    auth: (request, bindings) => authenticate(request, bindings, resolver),
    gitFactory: () => f.client,
    // Existing tests cover native HTMLRewriter in workerd. Fixtures contain only inert text.
    storeFactory: (git, options) => new HostedStore(git, { ...options, cleanHtml: async html => html }),
  })
  async function dispatch(path, options = {}, requestId = crypto.randomUUID(), operation = requestId) {
    assert.ok(path.startsWith('/') && !path.startsWith('//'))
    const span = { requestId, operation, path, method: options.method || 'GET', github: [] }
    const start = performance.now()
    try {
      const headers = new Headers(options.headers)
      if (!headers.has('Cf-Access-Jwt-Assertion')) headers.set('Cf-Access-Jwt-Assertion', jwt)
      const response = await scope.run(span, () => app.fetch(new Request(config.BETA_ORIGIN + path, { ...options, headers }), config))
      span.status = response.status
      return response
    } finally {
      span.ms = performance.now() - start
      traces.push(span)
    }
  }
  async function session() {
    const response = await dispatch('/_cms/session', {
      method: 'POST', headers: { Origin: config.BETA_ORIGIN, 'Content-Type': 'application/json' }, body: '{}',
    })
    assert.equal(response.status, 200)
    const cookie = response.headers.get('Set-Cookie').split(';')[0]
    const { csrfToken } = await response.json()
    return (path, method = 'GET', body, revision, operation, operationId) => dispatch('/_cms' + path, {
      method, headers: {
        Cookie: cookie, Origin: config.BETA_ORIGIN, 'Content-Type': 'application/json',
        'X-CMS-CSRF': csrfToken, ...(revision ? { 'If-Match': revision } : {}),
        ...(operationId ? { 'X-CMS-Operation': operationId } : {}),
      }, body: body === undefined ? undefined : JSON.stringify(body),
    }, undefined, operation)
  }
  return { ...f, config, controls, dispatch, documents, published, traces, session }
}

export async function data(response, status = 200) {
  const value = await response.json()
  assert.equal(response.status, status, JSON.stringify(value))
  return value
}
