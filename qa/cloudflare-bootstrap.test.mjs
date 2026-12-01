import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../cloudflare/bootstrap.mjs'

const env = { ACCESS_AUD: 'beta-audience', BETA_ADMIN_EMAIL: 'owner@example.test' }
const context = (email = env.BETA_ADMIN_EMAIL, aud = env.ACCESS_AUD) => ({ access: { aud, getIdentity: async () => ({ email }) } })
const request = (path = '/', options) => new Request('https://beta.example.test' + path, options)

test('bootstrap denies absent config, unsigned requests and forged Access headers', async () => {
  for (const [config, ctx] of [[{}, context()], [env, {}], [{ ...env, ACCESS_AUD: '' }, context()]]) {
    const result = await worker.fetch(request('/', { headers: { 'Cf-Access-Authenticated-User-Email': env.BETA_ADMIN_EMAIL, 'Cf-Access-Jwt-Assertion': 'forged' } }), config, ctx)
    assert.equal(result.status, 403)
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store')
    assert.match(result.headers.get('X-Robots-Tag'), /noindex/)
  }
})

test('bootstrap enforces app audience and exact administrator identity', async () => {
  for (const ctx of [context('other@example.test'), context(undefined, 'another-app'), { access: { aud: env.ACCESS_AUD, getIdentity: async () => { throw Error('unavailable') } } }]) {
    assert.equal((await worker.fetch(request(), env, ctx)).status, 403)
  }
  const result = await worker.fetch(request(), env, context())
  assert.equal(result.status, 200)
  assert.match(await result.text(), /ännu inte driftsatta/)
})

test('bootstrap exposes no CMS, mutation endpoints or assets', async () => {
  for (const path of ['/_cms/session', '/_cms/items', '/images/private.webp', '/ab-admin-portal']) {
    assert.equal((await worker.fetch(request(path), env, context())).status, 404)
  }
  assert.equal((await worker.fetch(request('/', { method: 'POST' }), env, context())).status, 405)
  assert.equal(await (await worker.fetch(request('/', { method: 'HEAD' }), env, context())).text(), '')
})
