import test from 'node:test'
import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'
import { claimRelease, releasePath, releaseProtocol, requestPath } from '../cloudflare/publication-release.mjs'
import { activeBetaBindings } from '../scripts/beta-active-deployment.mjs'
import { authorizeBetaDeploy } from '../scripts/beta-publication-claim.mjs'
import { fingerprint } from '../cloudflare/validation.mjs'

const workflow = '/actions/workflows/publish-beta.yml'
const dispatches = f => f.calls.filter(call => call.path === workflow + '/dispatches').map(call => call.body.inputs)
const itemPath = item => '/items/' + item.id
const put = (api, item, revision = null, id = crypto.randomUUID()) =>
  api(itemPath(item), 'PUT', { item, revision }, revision, 'save', id)

async function fixture(options = {}) {
  const f = await stage({ size: 12, ...options })
  f.config.CMS_PUBLICATION_PROTOCOL = releaseProtocol
  const api = await f.session(), other = await f.session()
  const published = { ...f.config }
  await data(await put(api, bottle(901)))
  return { f, api, other, published, savedCommit: f.state.head }
}

function run(f, request, status, conclusion = null) {
  f.state.runs = [{ id: 101, display_title: 'Publish beta ' + request.id, status, conclusion }]
}

function contentRelease(f, request, id = '101-1', live = { ...f.config }) {
  return claimRelease(f.client, {
    id, live, commit: request.contentCommit, fingerprint: request.fingerprint, requestId: request.id, codeOnly: false,
  })
}

function codeRelease(f, pinned, id = '102-1', live = { ...f.config }) {
  return claimRelease(f.client, {
    id, live, commit: pinned.PUBLISHED_CONTENT_COMMIT, fingerprint: pinned.PUBLISHED_CONTENT_FINGERPRINT,
    requestId: pinned.PUBLISHED_REQUEST_ID, codeOnly: true,
  })
}

function serve(f) {
  const release = f.value(releasePath)
  Object.assign(f.config, {
    PUBLISHED_CONTENT_COMMIT: release.commit, PUBLISHED_CONTENT_FINGERPRINT: release.fingerprint,
    PUBLISHED_REQUEST_ID: release.requestId || '', PUBLISHED_RELEASE_ID: release.id,
  })
}

async function start(f, api) {
  const status = await data(await api('/publish', 'POST', {}), 202)
  const request = f.value(requestPath)
  assert.equal(status.requestedId, request.id)
  assert.equal(status.running, true)
  assert.equal(request.protocol, releaseProtocol)
  return request
}

async function exerciseCrud(f, api, other, phase) {
  const before = f.value('catalogue.json').items
  const item = { ...bottle(1000 + phase), name: 'Fas ' + phase }
  const created = await data(await put(api, item))
  const edited = { ...item, name: item.name + ' redigerad' }
  const revised = await data(await put(other, edited, created.revision))
  await data(await put(api, item, created.revision), 409)
  const delayedRemove = crypto.randomUUID()
  const remove = (client = api, operation = delayedRemove) =>
    client(itemPath(item), 'DELETE', undefined, revised.revision, 'remove', operation)
  await data(await remove())
  const [deleted] = (await data(await other('/items/deleted'))).filter(row => row.id === item.id)
  assert.ok(deleted.restoreCommit)
  assert.equal(f.files().has('bottles/' + item.id + '.json'), false)
  assert.deepEqual(f.value('catalogue.json').items, before)
  const restored = await data(await other(itemPath(item) + '/restore', 'POST',
    { commit: deleted.restoreCommit, revision: null }, null, 'restore', crypto.randomUUID()))
  const head = f.state.head
  await data(await remove(other)) // Same operation replays its receipt.
  await data(await remove(other, crypto.randomUUID()), 409) // Fresh key still requires the right revision.
  assert.equal(f.files().get('bottles/' + item.id + '.json'), restored.revision)
  assert.notEqual(restored.revision, revised.revision)
  assert.deepEqual(f.value('catalogue.json').items.filter(row => row.id !== item.id), before)
  assert.deepEqual(f.value('catalogue.json').items.filter(row => row.id === item.id)
    .map(row => [row.name, row.revision]), [[edited.name, restored.revision]])
  assert.equal(f.value('deleted.json').items.some(row => row.id === item.id), false)
  assert.equal(f.files().has('operations/' + delayedRemove + '.json'), true)
  assert.notEqual(f.state.head, head) // Rejection of the fresh key is also recorded.
}

test('pinned CMS allows CRUD during unknown, queued, building and deploy verification phases', async () => {
  const { f, api, other, savedCommit, published } = await fixture()
  const request = await start(f, api)
  assert.equal(request.contentCommit, savedCommit)
  const immutable = f.entriesAt(request.contentCommit)
  const phases = [
    () => {},
    () => run(f, request, 'queued'),
    () => run(f, request, 'in_progress'),
    async () => { await contentRelease(f, request); run(f, request, 'completed', 'success') },
  ]
  for (const [phase, enter] of phases.entries()) {
    await enter()
    const status = await data(await api('/publication?detail=summary'))
    assert.equal(status.running, true)
    assert.equal(status.concurrentWrites, true)
    assert.equal(status.publishedCommit, published.PUBLISHED_CONTENT_COMMIT)
    await exerciseCrud(f, api, other, phase)
    const head = f.state.head
    const repeated = await data(await other('/publish', 'POST', {}), 202)
    assert.equal(repeated.requestedCommit, savedCommit)
    assert.equal(repeated.changesAfterRequest, true)
    assert.equal(f.state.head, head)
    assert.deepEqual(f.entriesAt(request.contentCommit), immutable)
  }
  const original = await data(await api('/content/contact'))
  const written = await data(await other('/content/contact', 'PUT', {
    value: { ...original.value, city: 'Ändrat under publicering' }, revision: original.revision,
  }, original.revision, 'contact', crypto.randomUUID()))
  assert.equal(f.value('content/contact.json').city, 'Ändrat under publicering')
  assert.equal(f.files().get('content/contact.json'), written.revision)
  assert.equal(f.value('catalogue.json').items.length, 17)
  assert.deepEqual(dispatches(f), [{ request_id: request.id, content_commit: savedCommit, content_fingerprint: request.fingerprint }])
  serve(f)
  const status = await data(await other('/publication'))
  assert.equal(status.running, false)
  assert.equal(status.releaseBlocked, false)
  assert.equal(status.publishedCommit, request.contentCommit)
  assert.equal(status.pending, true)
  assert.equal(status.pendingCount, 5)
  const next = await start(f, other)
  assert.notEqual(next.contentCommit, request.contentCommit)
  assert.notEqual(next.fingerprint, request.fingerprint)
  assert.equal(dispatches(f).length, 2)
  await assert.rejects(contentRelease(f, request, '101-2'), /ersatt/)
})

test('lost dispatch and lost atomic mutation responses preserve exactly one job and one mutation', async () => {
  const { f, api, other } = await fixture()
  f.controls.after = ({ route }) => { if (route === workflow + '/dispatches') throw Error('Lost dispatch response') }
  const replies = await Promise.all(Array.from({ length: 10 }, (_, index) =>
    (index % 2 ? api : other)('/publish', 'POST', {})))
  assert.deepEqual(replies.map(response => response.status).sort(), [...Array(9).fill(202), 503])
  assert.equal(dispatches(f).length, 1)
  const request = f.value(requestPath)
  f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Lost mutation response') }
  const [row] = await data(await api('/items'))
  const operation = crypto.randomUUID()
  const remove = (client = api) => client(itemPath(row), 'DELETE', undefined, row.revision, 'lost-delete', operation)
  await data(await remove(), 503)
  f.controls.after = null
  const confirmed = await data(await other('/operations/' + operation))
  assert.equal(confirmed.state, 'confirmed')
  const head = f.state.head
  assert.deepEqual(await data(await remove(other)), confirmed.result)
  assert.equal(f.state.head, head)
  assert.equal(f.value('catalogue.json').items.length, 12)
  assert.equal(f.value('deleted.json').items.filter(value => value.id === row.id).length, 1)
  assert.equal(f.files().has('bottles/' + row.id + '.json'), false)
  const status = await data(await other('/publication?detail=summary'))
  assert.equal(status.requestedId, request.id)
  assert.equal(status.running, true)
  assert.equal(status.verifying, true)
  assert.equal(status.changesAfterRequest, true)
  await data(await other('/publish', 'POST', {}), 202)
  assert.equal(dispatches(f).length, 1)
  run(f, request, 'in_progress')
  await contentRelease(f, request)
  serve(f)
  assert.equal((await data(await api('/publication'))).pendingCount, 1)
})

for (const first of ['claim', 'retire']) {
  test('retirement and a delayed deployment claim resolve atomically when ' + first + ' wins', { timeout: 5000 }, async () => {
    const { f, api, other } = await fixture()
    const request = await start(f, api)
    const retire = () => other('/publication/retire', 'POST', { requestId: request.id })
    const claim = () => contentRelease(f, request)
    const parked = Promise.withResolvers(), proceed = Promise.withResolvers()
    f.controls.before = async ({ route }) => {
      if (route !== '/graphql') return
      f.controls.before = null
      parked.resolve()
      await proceed.promise
    }
    const last = first === 'claim' ? retire() : claim().catch(error => error)
    try {
      await Promise.race([parked.promise, last.then(() => assert.fail('Expected CAS barrier'))])
      if (first === 'claim') await claim()
      else assert.deepEqual(await data(await retire()), { retired: true, requestId: request.id })
    } finally { proceed.resolve() }
    if (first === 'claim') {
      await data(await last, 409)
      assert.equal(f.value(releasePath).requestId, request.id)
      assert.equal(f.value(requestPath).retiredAt, undefined)
      run(f, request, 'completed', 'failure')
      const blocked = await data(await api('/publication'))
      assert.equal(blocked.releaseBlocked, true)
      assert.equal(blocked.running, true)
      await data(await other('/publish', 'POST', {}), 202)
      assert.equal(dispatches(f).length, 1)
      assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, f.published.commit)
      await data(await put(other, bottle(999))) // A stranded release does not strand work.
    } else {
      assert.match((await last).message, /avbruten/)
      assert.equal(f.files().has(releasePath), false)
      assert.equal(f.value(requestPath).id, request.id)
      assert.ok(f.value(requestPath).retiredAt)
      await data(await put(other, bottle(999)))
      const replacement = await start(f, other)
      assert.notEqual(replacement.id, request.id)
      await assert.rejects(claim, /ersatt/)
      await contentRelease(f, replacement, '103-1')
      assert.equal(f.value(releasePath).commit, replacement.contentCommit)
      assert.equal(dispatches(f).length, 2)
    }
  })
}

test('a failed build can be replaced, but a failed or uncertain deployment holds its claim', async () => {
  const { f, api, other, published } = await fixture()
  const failed = await start(f, api)
  run(f, failed, 'completed', 'failure')
  const before = await data(await api('/publication'))
  assert.equal(before.running, false)
  assert.equal(before.pendingCount, 1)
  assert.equal(before.publishedCommit, published.PUBLISHED_CONTENT_COMMIT)
  assert.ok(before.lastError)
  await data(await put(other, bottle(902)))
  const laterCommit = f.state.head
  const request = await start(f, other)
  assert.equal(request.contentCommit, laterCommit)
  await contentRelease(f, request, '102-1')
  run(f, request, 'completed', 'failure')
  assert.equal((await data(await api('/publication'))).releaseBlocked, true)
  assert.equal((await data(await other('/publish', 'POST', {}), 202)).requestedId, request.id)
  assert.equal(dispatches(f).length, 2)
  assert.equal(f.value('catalogue.json').items.length, 14)
  assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, published.PUBLISHED_CONTENT_COMMIT)
  serve(f) // Simulates Cloudflare accepting the deployment after the runner lost its response.
  assert.deepEqual(f.entriesAt(request.contentCommit).filter(([path]) => path.startsWith('bottles/')),
    f.entriesAt(f.config.PUBLISHED_CONTENT_COMMIT).filter(([path]) => path.startsWith('bottles/')))
  const status = await data(await api('/publication'))
  assert.equal(status.releaseBlocked, false)
  assert.equal(status.running, false)
  assert.equal(status.pending, false)
  assert.equal(status.publishedCommit, request.contentCommit)
})

test('definite dispatch rejection permits a new request and bars the rejected revision', async () => {
  const { f, api, other } = await fixture()
  f.controls.before = ({ route }) => {
    if (route === workflow + '/dispatches') return Response.json({}, { status: 422 })
  }
  await data(await api('/publish', 'POST', {}), 503)
  f.controls.before = null
  const rejected = f.value(requestPath)
  assert.equal(rejected.dispatchRejected, true)
  assert.equal((await data(await other('/publication'))).running, false)
  await assert.rejects(contentRelease(f, rejected), /avvisad/)
  await data(await put(other, bottle(902)))
  const laterCommit = f.state.head
  const current = await start(f, other)
  assert.equal(current.contentCommit, laterCommit)
  assert.notEqual(current.id, rejected.id)
  assert.equal(dispatches(f).length, 1)
})

for (const first of ['content', 'code']) {
  test('competing code and content releases are fenced when ' + first + ' claims first', { timeout: 5000 }, async () => {
    const { f, api, published } = await fixture()
    const request = await start(f, api)
    const attemptCode = () => codeRelease(f, published, '102-1', published)
    const attemptContent = () => contentRelease(f, request, '101-1', published)
    const order = first === 'content' ? [attemptContent, attemptCode] : [attemptCode, attemptContent]
    const parked = Promise.withResolvers(), proceed = Promise.withResolvers()
    f.controls.before = async ({ route }) => {
      if (route !== '/graphql') return
      f.controls.before = null
      parked.resolve()
      await proceed.promise
    }
    const competing = order[1]().catch(error => error)
    try {
      await Promise.race([parked.promise, competing.then(() => assert.fail('Expected CAS barrier'))])
      await order[0]()
    } finally { proceed.resolve() }
    assert.match((await competing).message, /ensamrätt/)
    assert.equal(f.value(releasePath).kind, first)
    const held = f.value(releasePath)
    assert.equal((await data(await api('/publication'))).releaseBlocked, true)
    assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, published.PUBLISHED_CONTENT_COMMIT)
    serve(f)
    if (held.kind === 'code') {
      assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, published.PUBLISHED_CONTENT_COMMIT)
      await contentRelease(f, request)
      serve(f)
    }
    assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, request.contentCommit)
    assert.equal(f.config.PUBLISHED_CONTENT_FINGERPRINT, request.fingerprint)
    await assert.rejects(codeRelease(f, published, '102-2'), /ändrats/)
    await assert.rejects(contentRelease(f, request, '101-2'), /redan driftsatt/)
    await codeRelease(f, { ...f.config }, '102-3')
    assert.equal(f.value(releasePath).requestId, request.id)
    assert.equal(f.value(releasePath).commit, request.contentCommit)
    assert.equal(f.value(releasePath).fingerprint, request.fingerprint)
    serve(f)
    assert.equal((await data(await api('/publication'))).running, false)
  })
}

test('active Cloudflare lookup pins a single version and extracts only its plain-text bindings', async () => {
  const older = crypto.randomUUID(), newer = crypto.randomUUID()
  const active = { created_on: '2026-12-05T15:00:00Z', versions: [{ version_id: newer, percentage: 100 }] }
  const olderDeploy = { created_on: '2026-12-05T14:00:00Z', versions: [{ version_id: older, percentage: 100 }] }
  const requests = []
  const cloudflare = async (url, options) => {
    const path = new URL(url).pathname
    assert.match(path, /\/workers\/scripts\/august-bistro-beta\//)
    assert.equal(options.headers.Authorization, 'Bearer synthetic-token')
    requests.push(path.split('/august-bistro-beta/')[1])
    if (url.endsWith('/deployments')) return Response.json({ success: true, result: { deployments: [olderDeploy, active] } })
    assert.match(url, new RegExp('/versions/' + newer + '$'))
    return Response.json({ success: true, result: { id: newer, resources: { bindings: [
      { type: 'plain_text', name: 'PUBLISHED_RELEASE_ID', text: '102-2' },
      { type: 'secret_text', name: 'UNEXPOSED', text: 'not-for-release' },
    ] } } })
  }
  assert.deepEqual(await activeBetaBindings('synthetic-token', cloudflare), { PUBLISHED_RELEASE_ID: '102-2' })
  assert.deepEqual(requests, ['deployments', 'versions/' + newer])
  active.versions[0].percentage = 50
  await assert.rejects(activeBetaBindings('synthetic-token', cloudflare), /one verified/)
  await assert.rejects(activeBetaBindings('synthetic-token', async () => Response.json({}, { status: 503 })), /Cannot verify/)
})

test('only an authenticated same-origin editor with the exact request may retire it', async () => {
  const { f, api } = await fixture()
  const request = await start(f, api)
  const head = f.state.head
  const path = '/_cms/publication/retire'
  const body = JSON.stringify({ requestId: request.id })
  const response = await f.dispatch(path, {
    method: 'POST', headers: { Origin: 'https://other.example.test', 'Content-Type': 'application/json' }, body,
  })
  assert.equal(response.status, 403)
  const noSession = await f.dispatch(path, {
    method: 'POST', headers: { Origin: f.config.BETA_ORIGIN, 'Content-Type': 'application/json' }, body,
  })
  assert.equal(noSession.status, 401)
  await data(await api('/publication/retire', 'POST', { requestId: crypto.randomUUID() }), 409)
  assert.equal(f.state.head, head)
  assert.equal(f.value(requestPath).id, request.id)
})

test('deployment CLI checks the built config, active provider version and exact private ref before starting Wrangler', async () => {
  const { f, api } = await fixture()
  const request = await start(f, api)
  const env = {
    CMS_RELEASE_ID: '500-1', CONTENT_COMMIT: request.contentCommit, CONTENT_FINGERPRINT: request.fingerprint,
    REQUEST_ID: request.id, BETA_CONTENT_BRANCH: 'dashboard-test', GITHUB_TOKEN: 'fixture-secret',
    CLOUDFLARE_API_TOKEN: 'fixture-cloudflare-token', CODE_ONLY: 'false',
  }
  const config = { name: 'august-bistro-beta', vars: {
    CMS_PUBLICATION_PROTOCOL: releaseProtocol,
    PUBLISHED_RELEASE_ID: env.CMS_RELEASE_ID, PUBLISHED_REQUEST_ID: request.id,
    PUBLISHED_CONTENT_COMMIT: request.contentCommit, PUBLISHED_CONTENT_FINGERPRINT: request.fingerprint,
    BETA_CONTENT_BRANCH: env.BETA_CONTENT_BRANCH,
  } }
  const versionId = crypto.randomUUID()
  let reads = 0
  async function fetcher(url, options) {
    reads++
    const { hostname, pathname } = new URL(url)
    if (hostname === 'api.cloudflare.com') {
      assert.equal(options.headers.Authorization, 'Bearer fixture-cloudflare-token')
      if (pathname.endsWith('/deployments')) return Response.json({ success: true, result: {
        deployments: [{ created_on: '2026-12-05T15:00:00Z', versions: [{ version_id: versionId, percentage: 100 }] }],
      } })
      assert.ok(pathname.endsWith('/versions/' + versionId))
      return Response.json({ success: true, result: { id: versionId, resources: { bindings: Object.entries({
        BETA_CONTENT_BRANCH: 'dashboard-test',
        PUBLISHED_CONTENT_COMMIT: f.config.PUBLISHED_CONTENT_COMMIT,
        PUBLISHED_CONTENT_FINGERPRINT: f.config.PUBLISHED_CONTENT_FINGERPRINT,
      }).map(([name, text]) => ({ name, text, type: 'plain_text' })) } } })
    }
    assert.equal(hostname, 'api.github.com')
    if (pathname === '/graphql') {
      const body = JSON.parse(options.body), branch = body.variables.input.branch
      assert.equal(branch.repositoryNameWithOwner, 'antwreger/august_bistro_beta_content')
      branch.repositoryNameWithOwner = 'example/august-content-beta'
      return f.client.fetcher(url, { ...options, body: JSON.stringify(body) })
    }
    const privateRepo = '/repos/antwreger/august_bistro_beta_content'
    if (pathname === privateRepo) {
      return Response.json({ private: f.state.private, full_name: 'antwreger/august_bistro_beta_content' })
    }
    assert.ok(pathname.startsWith(privateRepo + '/'))
    return f.client.fetcher(url.replace('/repos/antwreger/august_bistro_beta_content', '/repos/example/august-content-beta'), options)
  }
  await assert.rejects(authorizeBetaDeploy(env, { ...config, vars: { ...config.vars, PUBLISHED_CONTENT_COMMIT: f.published.commit } }, fetcher),
    /does not match/)
  assert.equal(reads, 0)
  assert.equal(f.files().has(releasePath), false)

  await authorizeBetaDeploy(env, config, fetcher)
  const head = f.state.head
  assert.deepEqual(f.value(releasePath), {
    id: '500-1', kind: 'content', commit: request.contentCommit, fingerprint: request.fingerprint, requestId: request.id,
  })
  await assert.rejects(authorizeBetaDeploy(env, config, fetcher), /ensamrätt/)
  assert.equal(f.state.head, head)
})

test('a rollback-compatible Worker honours the outstanding claim and cannot send a legacy request', async () => {
  const { f, api } = await fixture()
  const request = await start(f, api)
  await contentRelease(f, request)
  run(f, request, 'completed', 'failure')
  // An older edge instance can lack the runtime capability flag during rollout.
  delete f.config.CMS_PUBLICATION_PROTOCOL
  await data(await put(api, bottle(998)), 423)
  assert.equal((await data(await api('/publish', 'POST', {}), 202)).running, true)
  serve(f)
  assert.equal((await data(await api('/publication'))).running, false)
  await data(await put(api, bottle(999)))
  await data(await api('/publish', 'POST', {}), 423)
  assert.equal(dispatches(f).length, 1)
  assert.equal(f.value(requestPath).id, request.id)
})

test('two sessions racing on one revision record one write while unrelated data remains intact', async () => {
  const { f, api, other } = await fixture()
  const request = await start(f, api)
  run(f, request, 'in_progress')
  const [a, b, unrelated] = await data(await api('/items'))
  const update = (client, row, name) => put(client, { ...row, name }, row.revision)
  const [one, conflicting, independent] = await Promise.all([
    update(api, a, 'Första ändringen'),
    update(other, a, 'Andra ändringen'),
    update(other, b, 'Oberoende ändring'),
  ])
  assert.deepEqual([one.status, conflicting.status].sort(), [200, 409])
  const firstWon = one.status === 200
  assert.equal((await data(firstWon ? conflicting : one, 409)).operationState, 'rejected')
  const winner = await data(firstWon ? one : conflicting)
  const otherRow = await data(independent)
  assert.equal(f.value('bottles/' + a.id + '.json').name, firstWon ? 'Första ändringen' : 'Andra ändringen')
  assert.equal(f.files().get('bottles/' + a.id + '.json'), winner.revision)
  assert.equal(f.files().get('bottles/' + b.id + '.json'), otherRow.revision)
  assert.equal(f.files().get('bottles/' + unrelated.id + '.json'), unrelated.revision)
  assert.equal(f.value('catalogue.json').items.length, 13)
  assert.equal(f.value('deleted.json').items.length, 0)
  assert.equal(f.value(requestPath).contentCommit, request.contentCommit)
})

test('Actions outage does not block pinned writes and mismatched serving IDs do not release the deployment', async () => {
  const { f, api, other } = await fixture()
  const request = await start(f, api)
  f.controls.before = ({ route }) => {
    if (route.endsWith('/runs')) return Response.json({}, { status: 503 })
  }
  await data(await api('/publication?detail=summary'), 503)
  await data(await put(other, bottle(902)))
  assert.equal(f.value('catalogue.json').items.length, 14)
  assert.ok(f.traces.at(-1).github.every(call => !call.route.startsWith('/actions/')))
  await contentRelease(f, request)
  serve(f)
  f.config.PUBLISHED_RELEASE_ID = '101-2'
  const pending = await data(await api('/publication?detail=summary'))
  assert.equal(pending.concurrentWrites, true)
  assert.equal(pending.releaseBlocked, true)
  assert.equal(pending.running, true)
  await data(await other('/publish', 'POST', {}), 202)
  assert.equal(dispatches(f).length, 1)
  await data(await put(api, bottle(903)))
  assert.equal(f.value('catalogue.json').items.length, 15)
  serve(f)
  const status = await data(await api('/publication'))
  assert.equal(status.releaseBlocked, false)
  assert.equal(status.running, false)
  assert.equal(status.pendingCount, 2)
})

for (const first of ['save', 'request']) {
  test('publication pins the commit that actually precedes its reservation when ' + first + ' wins', { timeout: 5000 }, async () => {
    const { f, api, other } = await fixture()
    const before = f.state.head, item = bottle(902)
    const save = () => put(other, item)
    const request = () => api('/publish', 'POST', {})
    const [early, late] = first === 'save' ? [save, request] : [request, save]
    const parked = Promise.withResolvers(), proceed = Promise.withResolvers()
    f.controls.before = async ({ route }) => {
      if (route !== '/graphql') return
      f.controls.before = null
      parked.resolve()
      await proceed.promise
    }
    const outstanding = late()
    let afterEarly
    try {
      await Promise.race([parked.promise, outstanding.then(() => assert.fail('Expected CAS barrier'))])
      await data(await early(), first === 'save' ? 200 : 202)
      afterEarly = f.state.head
    } finally { proceed.resolve() }
    await data(await outstanding, first === 'save' ? 202 : 200)
    const record = f.value(requestPath)
    assert.equal(record.contentCommit, first === 'save' ? afterEarly : before)
    const pinned = await f.client.readSnapshotAt(record.contentCommit)
    assert.equal(pinned.files.has('bottles/' + item.id + '.json'), first === 'save')
    assert.equal(record.fingerprint, await fingerprint(pinned))
    assert.equal(dispatches(f).length, 1)
    assert.equal(dispatches(f)[0].content_commit, record.contentCommit)
    assert.equal(f.value('catalogue.json').items.length, 14)
  })
}
