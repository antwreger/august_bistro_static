import test from 'node:test'
import assert from 'node:assert/strict'
import { article, bottle, data, stage } from './helpers/cms-stage1.mjs'

const options = { size: 12 }
const itemPath = item => '/items/' + item.id
const dispatches = f => f.calls.filter(call => call.path.endsWith('/dispatches'))
function assertCatalogue(f, removed = []) {
  const rows = f.value('catalogue.json').items
  assert.deepEqual(rows.map(row => row.id).sort(), [...f.files().keys()]
    .filter(path => path.startsWith('bottles/')).map(path => path.slice(8, -5)).sort())
  for (const row of rows) {
    const { revision, ...value } = row
    assert.deepEqual(value, f.value('bottles/' + row.id + '.json'))
    assert.equal(revision, f.files().get('bottles/' + row.id + '.json'))
  }
  assert.deepEqual(f.value('deleted.json').items.map(row => row.id).sort(), removed.sort())
}

test('ten duplicate creates/deletes preserve ID, index, tombstone and unrelated files', async () => {
  const f = await stage(options), api = await f.session(), item = bottle(901)
  const before = new Map(f.files())
  const path = itemPath(item)
  const results = await Promise.all(Array.from({ length: 10 }, () => api(path, 'PUT', { item, revision: null })))
  assert.ok(results.some(result => result.ok))
  const row = f.value('catalogue.json').items.find(row => row.id === item.id)
  assert.equal(f.value('catalogue.json').items.length, 13)
  assertCatalogue(f)
  const head = f.state.head
  for (const revision of [undefined, 'a'.repeat(40)]) await data(await api(path, 'DELETE', undefined, revision), 409)
  assert.equal(f.state.head, head)
  const deletes = await Promise.all(Array.from({ length: 10 }, () => api(path, 'DELETE', undefined, row.revision)))
  assert.equal(deletes.filter(response => response.ok).length, 1)
  assertCatalogue(f, [item.id])
  assert.equal(f.value('catalogue.json').items.length, 12)
  const tombstone = f.value('deleted.json').items[0]
  assert.equal(tombstone.restoreCommit, head)
  await data(await api(path + '/restore', 'POST', { commit: tombstone.restoreCommit, revision: null }))
  assertCatalogue(f)
  for (const [file, sha] of before) if (!['catalogue.json', 'deleted.json'].includes(file)) assert.equal(f.files().get(file), sha)
})

test('two sessions preserve different writes and reject a conflicting edit of the same bottle', async () => {
  const f = await stage(options), one = await f.session(), two = await f.session()
  const [a, b] = await data(await one('/items'))
  const update = (api, row, name) => api(itemPath(row), 'PUT', { item: { ...row, name }, revision: row.revision })
  const results = await Promise.all([update(one, a, 'Session A'), update(two, b, 'Session B')])
  assert.deepEqual(results.map(r => r.status), [200, 200])
  const [current] = await data(await one('/items'))
  const race = await Promise.all([update(one, current, 'Första'), update(two, current, 'Andra')])
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409])
  const winner = race[0].ok ? 'Första' : 'Andra'
  assert.equal(f.value(`bottles/${a.id}.json`).name, winner)
  assert.equal(f.value(`bottles/${b.id}.json`).name, 'Session B')
  assertCatalogue(f)
})

for (const key of ['menu', 'hours', 'contact', 'news', 'tastings']) {
  test(`${key}: update/create/delete-or-reset, stale revision, restore and unrelated file hashes`, async () => {
    const f = await stage(options), api = await f.session(), path = '/content/' + key
    const before = new Map(f.files()), original = await data(await api(path))
    const edited = structuredClone(original.value), target = article('new', { time: '19:00' })
    if (key === 'menu') edited.sections[0].items.push({ id: 'new', name: 'Ny rätt', price: '99' })
    if (key === 'hours') edited.extraLines.push('Lördag 10–20')
    if (key === 'contact') edited.city = 'Ny ort'
    if (key === 'news' || key === 'tastings') edited.items.push(target)
    const start = f.state.head
    const saved = await data(await api(path, 'PUT', { value: edited, revision: original.revision }))
    assert.notEqual(saved.commit, start)
    assert.deepEqual((await data(await api(path))).value, saved.value)
    const added = saved.value.items?.at(-1) ?? saved.value.sections?.[0].items.at(-1)
    if (added) assert.equal(added.id, 'new')
    const second = structuredClone(saved.value)
    if (key === 'menu') second.sections[0].items.at(-1).name = 'Redigerad rätt'
    else if (key === 'news' || key === 'tastings') second.items.at(-1).title = 'Redigerad'
    else if (key === 'hours') second.line1 = 'Måndag 09–19'
    else second.city = 'Nästa ort'
    const changed = await data(await api(path, 'PUT', { value: second, revision: saved.revision }))
    const stale = await api(path, 'PUT', { value: original.value, revision: saved.revision })
    await data(stale, 409)
    assert.equal(f.state.head, changed.commit)
    const removed = await data(await api(path, 'PUT', { value: original.value, revision: changed.revision }))
    assert.deepEqual(removed.value, original.value)
    const restored = await data(await api(path + '/restore', 'POST', { commit: changed.commit, revision: removed.revision }))
    assert.deepEqual(restored.value, changed.value)
    assert.deepEqual(f.value('content/' + key + '.json'), changed.value)
    for (const [file, sha] of before) if (file !== 'content/' + key + '.json') assert.equal(f.files().get(file), sha)
  })
}

test('lost response after accepted Git commit and simulated transport timeout preserve final state', async () => {
  const f = await stage({ ...options, latencyMs: 2 }), api = await f.session()
  const item = bottle(901), path = itemPath(item), payload = { item, revision: null }
  f.controls.before = ({ route }) => { if (route === '/graphql') throw new DOMException('Injected timeout', 'TimeoutError') }
  const initial = f.state.head
  await data(await api(path, 'PUT', payload), 503)
  assert.equal(f.state.head, initial)
  f.controls.before = null
  f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Accepted upstream, response lost') }
  await data(await api(path, 'PUT', payload), 503)
  const accepted = f.state.head
  assert.notEqual(accepted, initial)
  f.controls.after = null
  await data(await api(path, 'PUT', payload))
  assert.equal(f.state.head, accepted)
  assertCatalogue(f)
  assert.equal(f.value('catalogue.json').items.length, 13)
})

test('ten duplicate publish calls dispatch once, pin exact commit and report failed run without advancing it', async () => {
  const f = await stage(options), api = await f.session()
  const item = bottle(901)
  await data(await api(itemPath(item), 'PUT', { item, revision: null }))
  const requested = f.state.head
  await Promise.all(Array.from({ length: 10 }, () => api('/publish', 'POST', {})))
  assert.equal(dispatches(f).length, 1)
  const record = f.value('publication/request.json')
  assert.equal(record.contentCommit, requested)
  assert.equal(dispatches(f)[0].body.inputs.content_commit, requested)
  assert.equal(dispatches(f)[0].body.inputs.request_id, record.id)
  f.controls.before = ({ route, method }) => {
    if (route.endsWith('/runs') && method === 'GET') return Response.json({}, { status: 503 })
  }
  await data(await api('/publication'), 503)
  assert.equal(f.config.PUBLISHED_CONTENT_COMMIT, f.published.commit)
  f.controls.before = null
  f.state.runs = [{ display_title: 'Publish beta ' + record.id, status: 'completed', conclusion: 'failure' }]
  const status = await data(await api('/publication'))
  assert.equal(status.publishedCommit, f.published.commit)
  assert.equal(status.running, false)
  assert.equal(status.pending, true)
  assert.ok(status.lastError)
  assertCatalogue(f)
})

test('two sessions editing different entries in the same document conflict without overwriting the winner', async () => {
  const f = await stage(options), one = await f.session(), two = await f.session()
  const path = '/content/news'
  const original = await data(await one(path))
  const otherSession = await data(await two(path))
  assert.equal(original.revision, otherSession.revision)
  const left = structuredClone(original.value), right = structuredClone(otherSession.value)
  left.items[0].title = 'Redaktör A'
  right.items[1].title = 'Redaktör B'
  const results = await Promise.all([
    one(path, 'PUT', { value: left, revision: original.revision }),
    two(path, 'PUT', { value: right, revision: otherSession.revision }),
  ])
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409])
  const winner = results[0].ok ? left : right
  const stored = await data(await one(path))
  assert.deepEqual(stored.value, winner)
  assert.deepEqual(stored.value.items.map(item => item.id), original.value.items.map(item => item.id))
  assert.deepEqual(f.value('content/news.json'), winner)
})
