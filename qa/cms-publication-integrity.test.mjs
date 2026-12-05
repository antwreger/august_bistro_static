import test from 'node:test'
import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'

const requestPath = 'publication/request.json'
const dispatches = f => f.calls.filter(call => call.path.endsWith('/dispatches'))
const runFor = (id, request, status, conclusion = null) =>
  ({ id, display_title: 'Publish beta ' + request.id, status, conclusion })

async function draft() {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  const item = bottle(901)
  const saved = await data(await one('/items/' + item.id, 'PUT', { item, revision: null }))
  return { f, one, two, saved }
}

for (const response of ['503 after acceptance', 'lost after acceptance']) {
  test(`${response}: an empty Actions list keeps the original reservation even after expiry`, async t => {
    const { f, one, two, saved } = await draft()
    if (response === '503 after acceptance') {
      const fetch = f.client.fetcher
      f.client.fetcher = async (url, options) => {
        const accepted = await fetch(url, options)
        return url.endsWith('/dispatches') ? Response.json({}, { status: 503 }) : accepted
      }
    } else {
      f.controls.after = ({ route }) => { if (route.endsWith('/dispatches')) throw Error('Lost dispatch response') }
    }
    await data(await one('/publish', 'POST', {}), 503)
    const request = f.value(requestPath), head = f.state.head
    assert.equal(request.contentCommit, saved.commit)
    assert.equal(request.dispatchRejected, undefined)
    t.mock.method(Date, 'now', () => Date.parse(request.requestedAt) + 121_000)
    const missing = await data(await two('/publication'))
    assert.equal(missing.running, true)
    assert.equal(missing.verifying, true)
    assert.equal(missing.publishedCommit, f.published.commit)
    assert.equal(missing.pending, true)
    const target = f.value('catalogue.json').items[0]
    await data(await two('/items/' + target.id, 'PUT', { item: { ...target, name: 'Blocked edit' }, revision: target.revision }), 423)
    await data(await two('/items/' + target.id, 'DELETE', undefined, target.revision), 423)
    await Promise.all([one('/publish', 'POST', {}), two('/publish', 'POST', {})].map(async reply => {
      assert.equal((await data(await reply, 202)).running, true)
    }))
    assert.equal(dispatches(f).length, 1)
    assert.equal(f.state.head, head)
    assert.deepEqual(f.value(requestPath), request)
    assert.equal(f.files().get('bottles/' + target.id + '.json'), target.revision)
    assert.deepEqual(f.value('deleted.json').items, [])

    f.state.runs = [runFor(42, request, 'in_progress')]
    assert.equal((await data(await two('/publication'))).verifying, false)
    f.state.runs = [runFor(42, request, 'completed', 'cancelled')]
    assert.equal((await data(await two('/publication'))).running, false)
    await data(await two('/items/' + target.id, 'PUT', { item: { ...target, name: 'After confirmed cancellation' }, revision: target.revision }))
    assert.equal(f.value('bottles/' + target.id + '.json').name, 'After confirmed cancellation')
  })
}

test('dispatch tracks its run by ID and waits for the serving revision after Actions succeeds', async t => {
  const { f, one, two, saved } = await draft()
  const fetch = f.client.fetcher
  let run
  f.client.fetcher = async (url, options) => {
    if (url.endsWith('/actions/runs/42')) return Response.json(run)
    const accepted = await fetch(url, options)
    return url.endsWith('/dispatches') ? Response.json({ workflow_run_id: 42 }) : accepted
  }
  await data(await one('/publish', 'POST', {}), 202)
  const request = f.value(requestPath), head = f.state.head
  assert.equal(dispatches(f)[0].body.return_run_details, true)
  assert.equal(request.runId, 42)
  run = runFor(42, request, 'completed', 'success')
  t.mock.method(Date, 'now', () => Date.parse(request.requestedAt) + 180_000)
  const staleWorker = await data(await two('/publication'))
  assert.equal(staleWorker.running, true)
  assert.equal(staleWorker.verifying, true)
  assert.equal(staleWorker.publishedCommit, f.published.commit)
  assert.equal((await data(await two('/publish', 'POST', {}), 202)).running, true)
  assert.equal(dispatches(f).length, 1)
  assert.equal(f.state.head, head)
  f.config.PUBLISHED_CONTENT_COMMIT = saved.commit
  f.config.PUBLISHED_CONTENT_FINGERPRINT = request.fingerprint
  const served = await data(await two('/publication'))
  assert.equal(served.running, false)
  assert.equal(served.pending, false)
  assert.equal(served.publishedCommit, saved.commit)
})

test('old bottle restore and delayed create cannot consume a newer deletion record', async () => {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  const [row, unrelated] = await data(await one('/items'))
  const path = '/items/' + row.id, file = 'bottles/' + row.id + '.json'
  const originalItem = { ...row, name: 'Version A' }
  const a = await data(await one(path, 'PUT', { item: originalItem, revision: row.revision }))
  await data(await one(path, 'DELETE', undefined, a.revision))
  const oldRestore = { commit: a.commit, revision: null }
  const revived = await data(await two(path + '/restore', 'POST', oldRestore))
  const retryHead = f.state.head
  const retry = await data(await one(path + '/restore', 'POST', oldRestore))
  assert.equal(retry.revision, revived.revision)
  assert.equal(f.state.head, retryHead)
  const newerItem = { ...originalItem, name: 'Version B' }
  const b = await data(await two(path, 'PUT', { item: newerItem, revision: revived.revision }))
  await data(await two(path, 'DELETE', undefined, b.revision))
  const latest = f.value('deleted.json'), head = f.state.head
  assert.equal(latest.items[0].restoreCommit, b.commit)
  await data(await one(path + '/restore', 'POST', oldRestore), 409)
  await data(await one(path, 'PUT', { item: originalItem, revision: null }), 409)
  assert.equal(f.state.head, head)
  assert.deepEqual(f.value('deleted.json'), latest)
  assert.equal(f.files().has(file), false)
  assert.equal(f.value('catalogue.json').items.length, 11)
  assert.equal(f.files().get('bottles/' + unrelated.id + '.json'), unrelated.revision)
  await data(await two(path + '/restore', 'POST', { commit: b.commit, revision: null }))
  assert.equal(f.value(file).name, 'Version B')
  assert.deepEqual(f.value('deleted.json').items, [])
})

test('definite rejection releases only that reservation even if the run listing is unavailable', async () => {
  const { f, one, two } = await draft()
  f.controls.before = ({ route }) => {
    if (route.endsWith('/dispatches')) return Response.json({}, { status: 422 })
    if (route.endsWith('/runs')) return Response.json({}, { status: 503 })
  }
  await data(await one('/publish', 'POST', {}), 503)
  const rejected = f.value(requestPath)
  assert.equal(rejected.rejectionStatus, 422)
  const status = await data(await two('/publication'))
  assert.equal(status.running, false)
  assert.equal(status.pending, true)
  assert.equal(status.publishedCommit, f.published.commit)
  assert.equal(dispatches(f).length, 0)
  const row = f.value('catalogue.json').items[0]
  await data(await two('/items/' + row.id, 'PUT', { item: { ...row, name: 'Editable after rejection' }, revision: row.revision }))
  assert.equal(f.value('bottles/' + row.id + '.json').name, 'Editable after rejection')
})

test('an accepted dispatch with an unsaved run ID remains reserved and can reconcile by title', async () => {
  const { f, one, two } = await draft()
  const fetch = f.client.fetcher
  f.client.fetcher = async (url, options) => {
    const accepted = await fetch(url, options)
    if (!url.endsWith('/dispatches')) return accepted
    f.controls.before = ({ route }) => route === '/graphql' ? Response.json({}, { status: 503 }) : undefined
    return Response.json({ workflow_run_id: 42 })
  }
  const reply = await data(await one('/publish', 'POST', {}), 202)
  const reservation = f.value(requestPath)
  assert.equal(reservation.runId, undefined)
  assert.equal(reply.running, true)
  assert.equal(reply.verifying, true)
  f.controls.before = null
  assert.equal((await data(await two('/publish', 'POST', {}), 202)).running, true)
  assert.equal(dispatches(f).length, 1)
  f.state.runs = [runFor(42, reservation, 'completed', 'failure')]
  assert.equal((await data(await two('/publication'))).running, false)
  assert.equal(f.value(requestPath).id, reservation.id)
})

test('Git compare-and-swap rechecks the deletion record after a concurrent restore and re-delete', async () => {
  const f = await stage({ size: 12 }), one = await f.session(), two = await f.session()
  const [row] = await data(await one('/items'))
  const path = '/items/' + row.id, file = 'bottles/' + row.id + '.json'
  await data(await one(path, 'DELETE', undefined, row.revision))
  const oldRestore = { commit: f.value('deleted.json').items[0].restoreCommit, revision: null }
  const waiting = Promise.withResolvers(), proceed = Promise.withResolvers()
  f.controls.before = async ({ route }) => {
    if (route !== '/graphql') return
    f.controls.before = null
    waiting.resolve()
    await proceed.promise
  }
  const delayedRestore = one(path + '/restore', 'POST', oldRestore)
  try {
    await Promise.race([
      waiting.promise,
      delayedRestore.then(response => { throw Error('Restore returned before the commit barrier: ' + response.status) }),
    ])
    const revived = await data(await two(path + '/restore', 'POST', oldRestore))
    await data(await two(path, 'DELETE', undefined, revived.revision))
    const head = f.state.head, record = f.value('deleted.json')
    assert.notEqual(record.items[0].restoreCommit, oldRestore.commit)
    proceed.resolve()
    await data(await delayedRestore, 409)
    assert.equal(f.state.head, head)
    assert.equal(f.files().has(file), false)
    assert.deepEqual(f.value('deleted.json'), record)
    assert.equal(f.value('catalogue.json').items.length, 11)
  } finally { proceed.resolve() }
})
