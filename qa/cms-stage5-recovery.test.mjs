import assert from 'node:assert/strict'
import test from 'node:test'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'
import { beginReleaseActivation, claimRelease, releasePath, releaseProtocol, requestPath } from '../cloudflare/publication-release.mjs'
import { activateBetaDeploy, uploadedBetaVersion } from '../scripts/beta-publication-claim.mjs'
import { describeActivationReply } from '../scripts/beta-active-deployment.mjs'

const betaRepo = '/repos/antwreger/august_bistro_beta_content'
const fakeRepo = '/repos/example/august-content-beta'
const reply = result => Response.json({ success: true, result })

async function fixture() {
  const f = await stage({ size: 12 })
  Object.assign(f.config, { CMS_PUBLICATION_PROTOCOL: releaseProtocol, BETA_CONTENT_BRANCH: 'dashboard-test' })
  const api = await f.session()
  const save = async n => {
    const item = bottle(n)
    return data(await api('/items/' + item.id, 'PUT', { item, revision: null }, null, 'save', crypto.randomUUID()))
  }
  await save(901)
  await data(await api('/publish', 'POST', {}), 202)
  const request = f.value(requestPath)
  const prepared = {
    id: '601-1', commit: request.contentCommit, fingerprint: request.fingerprint,
    requestId: request.id, versionId: crypto.randomUUID(), codeOnly: false,
  }
  const original = {
    id: crypto.randomUUID(),
    bindings: {
      BETA_CONTENT_BRANCH: 'dashboard-test',
      PUBLISHED_CONTENT_COMMIT: f.config.PUBLISHED_CONTENT_COMMIT,
      PUBLISHED_CONTENT_FINGERPRINT: f.config.PUBLISHED_CONTENT_FINGERPRINT,
    },
  }
  const candidate = {
    id: prepared.versionId,
    bindings: {
      BETA_CONTENT_BRANCH: 'dashboard-test', CMS_PUBLICATION_PROTOCOL: releaseProtocol,
      PUBLISHED_RELEASE_ID: prepared.id, PUBLISHED_REQUEST_ID: request.id,
      PUBLISHED_CONTENT_COMMIT: request.contentCommit, PUBLISHED_CONTENT_FINGERPRINT: request.fingerprint,
    },
  }
  const config = { name: 'august-bistro-beta', vars: { ...candidate.bindings } }
  const env = {
    CMS_RELEASE_ID: prepared.id, CONTENT_COMMIT: request.contentCommit, CONTENT_FINGERPRINT: request.fingerprint,
    REQUEST_ID: request.id, BETA_CONTENT_BRANCH: 'dashboard-test', GITHUB_TOKEN: 'fixture-secret',
    CLOUDFLARE_API_TOKEN: 'fixture-cloudflare-token', CODE_ONLY: 'false',
  }
  const provider = {
    active: original, deploymentId: crypto.randomUUID(), posts: [], reads: 0, onRead: null, send: deliver => reply(deliver()),
  }
  const instances = [original, candidate]
  const gitFetch = f.client.fetcher
  async function fetcher(url, options) {
    const { hostname, pathname } = new URL(url)
    if (hostname === 'api.cloudflare.com') {
      assert.match(pathname, /\/workers\/scripts\/august-bistro-beta\//)
      assert.equal(options.headers.Authorization, 'Bearer fixture-cloudflare-token')
      if (pathname.endsWith('/deployments') && options.method === 'POST') {
        provider.posts.push(JSON.parse(options.body))
        assert.deepEqual(provider.posts.at(-1), {
          strategy: 'percentage', versions: [{ version_id: prepared.versionId, percentage: 100 }],
          annotations: { 'workers/message': 'CMS beta release ' + prepared.id },
        })
        const lease = f.value(releasePath)
        assert.equal(lease.versionId, prepared.versionId)
        assert.ok(lease.activationStartedAt)
        return provider.send(() => {
          provider.active = candidate
          provider.deploymentId = crypto.randomUUID()
          return { id: provider.deploymentId, versions: [{ version_id: candidate.id, percentage: 100 }] }
        })
      }
      if (pathname.endsWith('/deployments')) {
        provider.reads++
        provider.onRead?.(provider.reads)
        return reply({
          deployments: [{ id: provider.deploymentId, created_on: '2026-12-05T19:00:00Z', versions: [{ version_id: provider.active.id, percentage: 100 }] }],
        })
      }
      const version = instances.find(instance => pathname.endsWith('/versions/' + instance.id))
      assert.ok(version)
      return reply({ id: version.id, resources: { bindings: [
        ...Object.entries(version.bindings).map(([name, text]) => ({ name, text, type: 'plain_text' })),
        ...(version === candidate ? [{ name: 'CF_VERSION_METADATA', type: 'version_metadata' }] : []),
      ] } })
    }
    assert.equal(hostname, 'api.github.com')
    if (pathname === '/graphql') {
      const body = JSON.parse(options.body), branch = body.variables.input.branch
      assert.equal(branch.repositoryNameWithOwner, 'antwreger/august_bistro_beta_content')
      branch.repositoryNameWithOwner = 'example/august-content-beta'
      return gitFetch(url, { ...options, body: JSON.stringify(body) })
    }
    if (pathname === betaRepo) return Response.json({ private: f.state.private, full_name: 'antwreger/august_bistro_beta_content' })
    assert.ok(pathname.startsWith(betaRepo + '/'))
    return gitFetch(url.replace(betaRepo, fakeRepo), options)
  }

  const sleeps = []
  const activate = (reconcile = {}) => activateBetaDeploy(env, config, candidate.id, fetcher, { sleep: async ms => { sleeps.push(ms) }, ...reconcile })
  return { f, api, request, prepared, candidate, provider, save, sleeps, activate }
}

const retire = (api, release) => api('/publication/release/retire', 'POST', { releaseId: release.id })
const runs = f => f.calls.filter(call => call.path.endsWith('/dispatches')).length

test('structured Wrangler upload output identifies a unique version and worker', () => {
  const versionId = crypto.randomUUID()
  const entry = { type: 'version-upload', version: 1, worker_name: 'august-bistro-beta', version_id: versionId }
  const ndjson = (...entries) => entries.map(value => JSON.stringify(value)).join('\n') + '\n'
  assert.equal(uploadedBetaVersion(ndjson({ type: 'milestone' }, entry)), versionId)
  assert.throws(() => uploadedBetaVersion(ndjson(entry, entry)), /Cannot identify/)
  assert.throws(() => uploadedBetaVersion(ndjson({ ...entry, worker_name: 'another' })), /Cannot identify/)
  assert.throws(() => uploadedBetaVersion(ndjson({ ...entry, version_id: 'bad' })), /Cannot identify/)
})

test('mismatched uploaded bindings stop activation before a lease or activation request', async () => {
  const { f, candidate, provider, activate } = await fixture()
  candidate.bindings.PUBLISHED_CONTENT_FINGERPRINT = '0'.repeat(64)
  const head = f.state.head
  await assert.rejects(activate, /Uploaded Worker does not match/)
  assert.equal(f.state.head, head)
  assert.equal(f.files().has(releasePath), false)
  assert.equal(provider.posts.length, 0)
})

test('a committed preparation with a lost Git response is safely withdrawn before any activation', async () => {
  const { f, api, prepared, request, provider, activate } = await fixture()
  f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Lost preparation response') }
  await assert.rejects(activate, /kunde inte nås/)
  f.controls.after = null
  assert.equal(f.value(releasePath).activationStartedAt, undefined)
  assert.equal(f.value(releasePath).versionId, prepared.versionId)
  assert.equal(provider.posts.length, 0)
  assert.equal((await data(await api('/publication'))).releaseId, prepared.id)
  await data(await retire(api, prepared))
  const retired = f.value(releasePath).retiredAt
  assert.ok(retired)
  assert.equal(f.value(requestPath).retiredAt, retired)
  await assert.rejects(beginReleaseActivation(f.client, prepared.id, prepared.versionId), /kan inte aktiveras igen/)
  await data(await api('/publish', 'POST', {}), 202)
  assert.notEqual(f.value(requestPath).id, request.id)
  assert.equal(runs(f), 2)
  assert.equal(provider.posts.length, 0)
})

for (const first of ['begin', 'retire']) {
  test('activation intent and withdrawal have a single winner when ' + first + ' arrives first', { timeout: 5000 }, async () => {
    const { f, api, prepared, provider, request } = await fixture()
    await claimRelease(f.client, { ...prepared, live: f.config })
    const actions = {
      begin: () => beginReleaseActivation(f.client, prepared.id, prepared.versionId),
      retire: () => retire(api, prepared),
    }
    const blocked = Promise.withResolvers(), proceed = Promise.withResolvers()
    f.controls.before = async ({ route }) => {
      if (route !== '/graphql') return
      f.controls.before = null
      blocked.resolve()
      await proceed.promise
    }
    const loser = actions[first === 'begin' ? 'retire' : 'begin']().catch(error => error)
    try {
      await Promise.race([blocked.promise, loser.then(() => assert.fail('Expected Git CAS barrier'))])
      const winner = await actions[first]()
      if (first === 'retire') await data(winner)
    } finally { proceed.resolve() }
    const result = await loser
    const release = f.value(releasePath)
    if (first === 'begin') {
      await data(result, 409)
      assert.ok(release.activationStartedAt)
      assert.equal(f.value(requestPath).retiredAt, undefined)
      assert.equal((await data(await api('/publication'))).releaseBlocked, true)
    } else {
      assert.match(result.message, /kan inte aktiveras igen/)
      assert.ok(release.retiredAt)
      assert.equal(f.value(requestPath).retiredAt, release.retiredAt)
      assert.equal((await data(await api('/publication'))).running, false)
    }
    assert.equal(f.value(requestPath).id, request.id)
    assert.equal(provider.posts.length, 0)
  })
}

test('lost activation response holds the place until the exact version is serving', async () => {
  const { f, api, prepared, provider, candidate, request, save, activate } = await fixture()
  let arrive
  provider.send = deliver => { arrive = deliver; throw Error('Activation response lost before the provider outcome was visible') }
  await assert.rejects(activate, /Activation response lost/)
  assert.equal(provider.posts.length, 1)
  await data(await retire(api, prepared), 409)
  await data(await api('/publish', 'POST', {}), 202)
  assert.equal(runs(f), 1)
  await assert.rejects(activate, /ensamrätt/)
  assert.equal(provider.posts.length, 1)
  await save(902)
  assert.equal(f.value('catalogue.json').items.length, 14)

  arrive() // A provider can still commit the POST after the client reported failure.
  Object.assign(f.config, candidate.bindings, { CF_VERSION_METADATA: { id: crypto.randomUUID() } })
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  f.config.CF_VERSION_METADATA.id = candidate.id
  const confirmed = await data(await api('/publication'))
  assert.equal(confirmed.running, false)
  assert.equal(confirmed.releaseBlocked, false)
  assert.equal(confirmed.publishedCommit, request.contentCommit)
  assert.equal(confirmed.pendingCount, 1)
  assert.equal(runs(f), 1)
})

test('explicit Cloudflare authorization refusal is recorded and cannot revive the old request', async () => {
  const { f, api, request, prepared, provider, activate } = await fixture()
  provider.send = () => Response.json({ success: false, result: null, errors: [{ code: 10000 }] }, { status: 403 })
  await assert.rejects(activate, /explicitly rejected/)
  assert.equal(provider.posts.length, 1)
  assert.equal(f.value(releasePath).activationRejectionStatus, 403)
  assert.ok(f.value(requestPath).deploymentRejectedAt)
  const status = await data(await api('/publication'))
  assert.equal(status.releaseBlocked, false)
  assert.equal(status.running, false)
  assert.match(status.lastError, /Cloudflare avvisade/)
  await assert.rejects(beginReleaseActivation(f.client, prepared.id, prepared.versionId), /kan inte aktiveras igen/)
  await assert.rejects(claimRelease(f.client, { ...prepared, id: '601-2', live: f.config }), /avvisad/)
  await data(await api('/publish', 'POST', {}), 202)
  assert.notEqual(f.value(requestPath).id, request.id)
  assert.equal(runs(f), 2)
  assert.equal(provider.posts.length, 1)
})

for (const [status, code] of [[503, 10000], [403, 12345], [429, 10000]]) {
  test('Cloudflare HTTP ' + status + ' with code ' + code + ' cannot clear an activation', async t => {
    const { f, api, prepared, provider, activate } = await fixture()
    t.mock.method(console, 'error', () => {})
    provider.send = () => Response.json({ success: false, result: null, errors: [{ code }] }, { status })
    await assert.rejects(activate, /did not confirm/)
    assert.equal(f.value(releasePath).activationRejectionStatus, undefined)
    await data(await retire(api, prepared), 409)
    await data(await api('/publish', 'POST', {}), 202)
    assert.equal(runs(f), 1)
    assert.equal(provider.posts.length, 1)
  })
}

test('a successful single activation is tied to the accepted version and deployment ID', async () => {
  const { f, api, prepared, candidate, provider, activate } = await fixture()
  assert.match((await activate()).deploymentId, /^[a-f0-9-]{36}$/)
  assert.equal(provider.posts.length, 1)
  assert.equal(provider.active, candidate)
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  Object.assign(f.config, candidate.bindings, { CF_VERSION_METADATA: { id: candidate.id } })
  const status = await data(await api('/publication'))
  assert.equal(status.releaseBlocked, false)
  assert.equal(status.pending, false)
  assert.equal(status.publishedCommit, prepared.commit)
  await assert.rejects(activate, /ensamrätt/)
  assert.equal(provider.posts.length, 1)
})

test('a lost activation-intent commit response neither sends activation nor allows a blind withdrawal', async () => {
  const { f, api, prepared, provider, activate } = await fixture()
  f.controls.after = ({ route }) => {
    if (route === '/graphql' && f.value(releasePath).activationStartedAt) throw Error('Lost activation intent response')
  }
  await assert.rejects(activate, /kunde inte nås/)
  f.controls.after = null
  assert.ok(f.value(releasePath).activationStartedAt)
  assert.equal(provider.posts.length, 0)
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  await data(await retire(api, prepared), 409)
  await data(await api('/publish', 'POST', {}), 202)
  assert.equal(runs(f), 1)
  await assert.rejects(activate, /ensamrätt/)
  assert.equal(provider.posts.length, 0)
})

test('retiring a prepared code deployment does not withdraw a queued content request', async () => {
  const { f, api, request, prepared, provider } = await fixture()
  const code = {
    id: '602-1', commit: f.config.PUBLISHED_CONTENT_COMMIT, fingerprint: f.config.PUBLISHED_CONTENT_FINGERPRINT,
    versionId: crypto.randomUUID(), codeOnly: true, live: f.config,
  }
  await claimRelease(f.client, code)
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  assert.equal((await data(await retire(api, code))).retired, true)
  assert.equal(f.value(requestPath).id, request.id)
  assert.equal(f.value(requestPath).retiredAt, undefined)
  assert.equal((await data(await api('/publication'))).releaseBlocked, false)
  await assert.rejects(beginReleaseActivation(f.client, code.id, code.versionId), /kan inte aktiveras igen/)
  await claimRelease(f.client, { ...prepared, live: f.config })
  assert.equal(f.value(releasePath).id, prepared.id)
  assert.equal(f.value(releasePath).requestId, request.id)
  assert.equal(provider.posts.length, 0)
})

test('the reply observed on the beta, an ID without versions, is confirmed by reading the exact serving version', async t => {
  const { candidate, f, provider, sleeps, activate } = await fixture()
  const logged = []
  t.mock.method(console, 'error', message => logged.push(String(message)))
  provider.send = deliver => reply({ id: deliver().id })
  assert.deepEqual(await activate(), { deploymentId: provider.deploymentId, activeDeploymentId: provider.deploymentId })
  assert.equal(provider.posts.length, 1)
  assert.equal(provider.active, candidate)
  assert.deepEqual(sleeps, [])
  assert.deepEqual(logged, [])
  assert.ok(f.value(releasePath).activationStartedAt)
})

test('an accepted ID whose version never serves fails without a second activation and keeps the place blocked', async () => {
  const { f, api, prepared, provider, activate } = await fixture()
  provider.send = () => reply({ id: crypto.randomUUID() })
  await assert.rejects(activate, /accepted beta activation [a-f0-9-]{36} but the version is not serving yet/)
  assert.equal(provider.posts.length, 1)
  assert.equal(provider.reads, 1 + 6)
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  await data(await retire(api, prepared), 409)
  await data(await api('/publish', 'POST', {}), 202)
  assert.equal(runs(f), 1)
})

for (const replyType of ['incomplete response', 'lost response']) {
  test('an already active deployment reconciles an ' + replyType + ' without sending activation twice', async t => {
    const { candidate, f, provider, activate } = await fixture()
    t.mock.method(console, 'error', () => {})
    provider.send = deliver => {
      const delivery = deliver()
      if (replyType === 'lost response') throw Error('Provider response lost')
      return reply({ id: delivery.id, versions: [] })
    }
    assert.deepEqual(await activate(), { deploymentId: provider.deploymentId, reconciled: true })
    assert.equal(provider.posts.length, 1)
    assert.equal(provider.active, candidate)
    assert.equal(f.value(releasePath).versionId, candidate.id)
    assert.ok(f.value(releasePath).activationStartedAt)
  })
}

test('a lost reply is reconciled by bounded reads once the exact version becomes visible, without a second activation', async () => {
  const { candidate, f, provider, sleeps, activate } = await fixture()
  let arrive
  provider.send = deliver => { arrive = deliver; throw Error('Provider response lost') }
  // Cloudflare makes the deployment visible only after the runner has read the old state twice.
  provider.onRead = reads => { if (reads === 4) arrive() }
  assert.deepEqual(await activate(), { deploymentId: provider.deploymentId, reconciled: true })
  assert.equal(provider.posts.length, 1)
  assert.equal(provider.active, candidate)
  assert.equal(provider.reads, 4) // one authorization read and three reconciliation reads
  assert.deepEqual(sleeps, [5000, 5000])
  assert.ok(f.value(releasePath).activationStartedAt)
})

test('an activation that never becomes visible fails after the read budget and keeps the place blocked', async () => {
  const { f, api, prepared, provider, sleeps, activate } = await fixture()
  provider.send = () => { throw Error('Provider response lost') }
  await assert.rejects(activate, /Provider response lost/)
  assert.equal(provider.posts.length, 1)
  assert.equal(provider.reads, 1 + 6)
  assert.equal(sleeps.length, 5)
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  await data(await retire(api, prepared), 409)
  await data(await api('/publish', 'POST', {}), 202)
  assert.equal(runs(f), 1)
})

test('an unparseable activation reply is logged by shape and reconciled from the active deployment', async t => {
  const { candidate, provider, activate } = await fixture()
  const logged = []
  t.mock.method(console, 'error', message => logged.push(String(message)))
  provider.send = deliver => { deliver(); return new Response('<html>gateway</html>', { status: 200 }) }
  assert.equal((await activate()).reconciled, true)
  assert.equal(provider.active, candidate)
  assert.equal(provider.posts.length, 1)
  assert.deepEqual(logged.map(line => JSON.parse(line.replace('Unconfirmed activation reply: ', ''))), [{ status: 200, bodyType: 'unparseable' }])
})

test('an unexpected activation reply shape is logged without values that could carry secrets or content', async t => {
  const { candidate, provider, activate } = await fixture()
  const logged = []
  t.mock.method(console, 'error', message => logged.push(String(message)))
  provider.send = deliver => {
    const delivery = deliver()
    return reply({ ...delivery, id: '0190f1c2-3d4e-7f00-8a00-000000000001', secretBinding: 'fixture-cloudflare-token', author_email: 'editor@example.test' })
  }
  assert.equal((await activate()).reconciled, true)
  assert.equal(provider.posts.length, 1)
  assert.equal(logged.length, 1)
  assert.doesNotMatch(logged[0], /fixture-cloudflare-token|editor@example\.test|0190f1c2/)
  const shape = JSON.parse(logged[0].replace('Unconfirmed activation reply: ', ''))
  assert.equal(shape.idMatchesUuidPattern, false)
  assert.equal(shape.idVersionDigit, '7')
  assert.deepEqual(shape.versions, [{ keys: ['percentage', 'version_id'], versionMatches: true, percentageType: 'number', percentage: 100 }])
  assert.ok(shape.resultKeys.includes('secretBinding'))
  assert.equal(candidate.id, provider.active.id)
})

test('the reply summary reports types and codes only', () => {
  const versionId = crypto.randomUUID()
  assert.deepEqual(describeActivationReply(500, { success: false, errors: [{ code: 10013, message: 'internal detail' }], result: null }, versionId), {
    status: 500, bodyType: 'object', success: false, errorCodes: [10013], resultType: 'null', resultKeys: [],
    idType: 'undefined', idMatchesUuidPattern: false, idVersionDigit: null, versionsType: 'undefined', versions: [],
  })
})

test('the workflow template stops deployments from any branch but dashboard-test before secrets are used', async () => {
  const { readFile } = await import('node:fs/promises')
  const { spawnSync } = await import('node:child_process')
  const template = await readFile(new URL('../cloudflare/content-repository/publish-beta.yml', import.meta.url), 'utf8')
  const steps = template.split('\n      - ')
  const guardIndex = steps.findIndex(step => step.startsWith('name: Allow deployments only from dashboard-test'))
  assert.ok(guardIndex > 0)
  assert.ok(!steps.slice(0, guardIndex + 1).some(step => step.includes('secrets.')), 'no secret before or in the guard')
  assert.equal(guardIndex, 1, 'the guard is the first step')
  const script = steps[guardIndex].split('run: |\n')[1].split('\n').map(line => line.replace(/^ {10}/, '')).join('\n')
  const guard = (GITHUB_REF, VALIDATE_ONLY) => spawnSync('bash', ['-c', script], { env: { GITHUB_REF, VALIDATE_ONLY } }).status
  assert.equal(guard('refs/heads/dashboard-test', 'false'), 0)
  assert.equal(guard('refs/heads/main', 'false'), 1)
  assert.equal(guard('refs/heads/main', ''), 1)
  assert.equal(guard('refs/tags/dashboard-test', 'false'), 1)
  assert.equal(guard('refs/heads/main', 'true'), 0)
})
