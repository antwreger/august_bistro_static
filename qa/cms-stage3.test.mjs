import test from 'node:test'
import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'

test('A → B → A never makes old bottle or document revisions valid again', async () => {
  const f = await stage({ size: 12 }), api = await f.session()
  const item = bottle(902), path = '/items/' + item.id
  const a = await data(await api(path, 'PUT', { item, revision: null }))
  const b = await data(await api(path, 'PUT', { item: { ...item, name: 'B' }, revision: a.revision }))
  const a2 = await data(await api(path, 'PUT', { item, revision: b.revision }))
  assert.notEqual(a2.revision, a.revision)
  await data(await api(path, 'DELETE', undefined, a.revision), 409)
  assert.equal(f.files().get('bottles/' + item.id + '.json'), a2.revision)
  const contact = '/content/contact', old = await data(await api(contact))
  const changed = await data(await api(contact, 'PUT', { value: { ...old.value, city: 'B' }, revision: old.revision }))
  const restored = await data(await api(contact, 'PUT', { value: old.value, revision: changed.revision }))
  assert.notEqual(restored.revision, old.revision)
  await data(await api(contact, 'PUT', { value: { ...old.value, city: 'Delayed' }, revision: old.revision }), 409)
  assert.deepEqual(f.value('content/contact.json'), old.value)
})

function requestWithId(f, session) {
  return async (id, path, method = 'GET', body, revision) => {
    const headers = { ...session, ...(id ? { 'X-CMS-Operation': id } : {}), ...(revision ? { 'If-Match': revision } : {}) }
    return f.dispatch('/_cms' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  }
}
async function sessionFor(f) {
  const open = await f.dispatch('/_cms/session', { method: 'POST', headers: { Origin: f.config.BETA_ORIGIN, 'Content-Type': 'application/json' }, body: '{}' })
  const session = { Cookie: open.headers.get('Set-Cookie').split(';')[0], 'X-CMS-CSRF': (await open.json()).csrfToken, Origin: f.config.BETA_ORIGIN, 'Content-Type': 'application/json' }
  return { f, api: requestWithId(f, session) }
}
async function fixture() { return sessionFor(await stage({ size: 12 })) }

test('status remains unknown before a delayed commit and confirms the same operation afterwards', async () => {
  const { f, api } = await fixture(), id = crypto.randomUUID(), [row, other] = await data(await api(null, '/items'))
  const path = '/items/' + row.id, paused = Promise.withResolvers(), proceed = Promise.withResolvers()
  f.controls.before = async ({ route }) => {
    if (route !== '/graphql') return
    f.controls.before = null
    paused.resolve()
    await proceed.promise
  }
  const mutation = api(id, path, 'DELETE', undefined, row.revision)
  try {
    await Promise.race([paused.promise, mutation.then(() => { throw Error('Expected Git barrier') })])
    const unknown = await data(await api(null, '/operations/' + id), 202)
    assert.equal(unknown.state, 'unknown')
    assert.ok(f.files().has('bottles/' + row.id + '.json'))
  } finally { proceed.resolve(); await mutation }
  assert.equal((await data(await api(null, '/operations/' + id))).state, 'confirmed')
  assert.equal(f.files().has('bottles/' + row.id + '.json'), false)
  assert.equal(f.files().get('bottles/' + other.id + '.json'), other.revision)
  assert.deepEqual(f.value('deleted.json').items.map(item => item.id), [row.id])
})

test('duplicated keys only confirm the original payload, even after response loss', async () => {
  const { f, api } = await fixture(), id = crypto.randomUUID(), item = bottle(902), path = '/items/' + item.id
  f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Response lost after commit') }
  await data(await api(id, path, 'PUT', { item, revision: null }), 503)
  f.controls.after = null
  const head = f.state.head
  const receipt = await data(await api(null, '/operations/' + id))
  assert.equal(receipt.state, 'confirmed')
  assert.equal(receipt.result.id, item.id)
  await data(await api(id, path, 'PUT', { item: { ...item, name: 'Other payload' }, revision: null }), 409)
  const replies = await Promise.all(Array.from({ length: 10 }, () => api(id, path, 'PUT', { item, revision: null })))
  for (const response of replies) assert.deepEqual(await data(response), receipt.result)
  assert.equal(f.state.head, head)
  assert.equal(f.value('catalogue.json').items.filter(row => row.id === item.id).length, 1)
})

test('cancelling an unknown operation wins atomically against an outstanding content commit', async () => {
  const { f, api } = await fixture(), id = crypto.randomUUID(), [row] = await data(await api(null, '/items'))
  const paused = Promise.withResolvers(), proceed = Promise.withResolvers()
  f.controls.before = async ({ route }) => {
    if (route !== '/graphql') return
    f.controls.before = null
    paused.resolve()
    await proceed.promise
  }
  const mutation = api(id, '/items/' + row.id, 'DELETE', undefined, row.revision)
  try {
    await Promise.race([paused.promise, mutation.then(() => { throw Error('Expected Git barrier') })])
    const result = await data(await api(null, '/operations/' + id + '/cancel', 'POST', {}))
    assert.equal(result.state, 'cancelled')
  } finally { proceed.resolve(); await mutation }
  assert.equal((await mutation).status, 409)
  assert.equal(f.files().get('bottles/' + row.id + '.json'), row.revision)
  assert.deepEqual(f.value('deleted.json').items, [])
})

test('concurrent keyed writes preserve unrelated bottles and reject a conflicting second editor', async () => {
  const { f, api } = await fixture(), { api: otherApi } = await sessionFor(f)
  const [a, b, unrelated] = await data(await api(null, '/items'))
  const update = (client, row, name) => client(crypto.randomUUID(), '/items/' + row.id, 'PUT', {
    item: { ...row, name }, revision: row.revision,
  })
  const head = f.state.head
  const responses = await Promise.all([update(api, a, 'Editor A'), update(otherApi, b, 'Editor B')])
  const [writtenA, writtenB] = await Promise.all(responses.map(response => data(response)))
  assert.notEqual(f.state.head, head)
  assert.equal(f.value('bottles/' + a.id + '.json').name, 'Editor A')
  assert.equal(f.value('bottles/' + b.id + '.json').name, 'Editor B')
  assert.equal(f.files().get('bottles/' + unrelated.id + '.json'), unrelated.revision)
  assert.equal(f.value('catalogue.json').items.find(item => item.id === a.id).revision, writtenA.revision)
  assert.equal(f.value('catalogue.json').items.find(item => item.id === b.id).revision, writtenB.revision)
  const blocked = await update(otherApi, a, 'Outdated editor')
  assert.equal((await data(blocked, 409)).operationState, 'rejected')
  assert.equal(f.files().get('bottles/' + a.id + '.json'), writtenA.revision)
  assert.equal(f.value('deleted.json').items.length, 0)
})

test('rejected and repeated document requests preserve actual contents and publish protection', async () => {
  const { f, api } = await fixture(), { api: otherApi } = await sessionFor(f)
  const unrelated = f.files().get('content/menu.json')
  const path = '/content/contact', original = await data(await api(null, path))
  const invalid = crypto.randomUUID()
  const rejected = await data(await api(invalid, path, 'PUT', { value: null, revision: original.revision }), 400)
  assert.equal(rejected.operationState, 'rejected')
  assert.equal((await data(await api(null, '/operations/' + invalid))).state, 'rejected')
  const change = { value: { ...original.value, city: 'Accepted' }, revision: original.revision }
  await data(await api(invalid, path, 'PUT', change), 409)
  const id = crypto.randomUUID(), [saved, conflict] = await Promise.all([
    api(id, path, 'PUT', change),
    otherApi(crypto.randomUUID(), path, 'PUT', { ...change, value: { ...change.value, city: 'Concurrent' } }),
  ])
  const statuses = [saved.status, conflict.status].sort()
  assert.deepEqual(statuses, [200, 409])
  const acceptedId = saved.ok ? id : null
  assert.equal(f.value('content/contact.json').city, saved.ok ? 'Accepted' : 'Concurrent')
  assert.equal(f.files().get('content/menu.json'), unrelated)
  await data(await api(null, '/publish', 'POST', {}), 202)
  const head = f.state.head
  if (acceptedId) {
    await data(await api(acceptedId, path, 'PUT', change))
    await data(await api(acceptedId, '/content/hours', 'PUT', change), 409)
  }
  await data(await api(crypto.randomUUID(), path, 'PUT', change), 423)
  await data(await api(null, '/operations/' + crypto.randomUUID() + '/cancel', 'POST', {}), 423)
  assert.equal(f.state.head, head)
})

test('old operation receipts for deletion and restoration cannot change a later cycle', async () => {
  const { f, api } = await fixture(), [row] = await data(await api(null, '/items'))
  const id = row.id, path = '/items/' + id, removeId = crypto.randomUUID(), restoreId = crypto.randomUUID()
  await data(await api(removeId, path, 'DELETE', undefined, row.revision))
  const original = f.value('deleted.json').items[0]
  const restore = { commit: original.restoreCommit, revision: null }
  const restored = await data(await api(restoreId, path + '/restore', 'POST', restore))
  assert.notEqual(restored.revision, row.revision)
  await data(await api(crypto.randomUUID(), path, 'DELETE', undefined, restored.revision))
  const head = f.state.head
  await data(await api(removeId, path, 'DELETE', undefined, row.revision))
  await data(await api(restoreId, path + '/restore', 'POST', restore))
  assert.equal(f.state.head, head)
  await data(await api(crypto.randomUUID(), path + '/restore', 'POST', restore), 409)
  assert.equal(f.files().has('bottles/' + id + '.json'), false)
  assert.equal(f.value('catalogue.json').items.some(item => item.id === id), false)
  assert.deepEqual(f.value('deleted.json').items.map(({ id, revision }) => [id, revision]), [[id, restored.revision]])
})
