import test from 'node:test'
import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'

const options = { size: 12 }
const dispatches = f => f.calls.filter(call => call.path.endsWith('/dispatches'))

async function draft() {
  const f = await stage(options), api = await f.session()
  const item = bottle(901)
  const saved = await data(await api('/items/' + item.id, 'PUT', { item, revision: null }))
  return { f, api, saved }
}

test('definitive rejection preserves the candidate and a retry starts one accepted job', async () => {
  const { f, api, saved } = await draft()
  f.controls.before = ({ route }) => route.endsWith('/dispatches') ? Response.json({}, { status: 422 }) : undefined
  await data(await api('/publish', 'POST', {}), 503)
  const rejected = f.value('publication/request.json')
  const after = await data(await api('/publication'))
  assert.equal(after.running, false)
  assert.match(after.lastError, /avvisades/)
  assert.equal(after.publishedCommit, f.published.commit)
  assert.equal(rejected.contentCommit, saved.commit)
  const retryHead = f.state.head
  f.controls.before = null
  const otherSession = await f.session()
  const replies = await Promise.all([api('/publish', 'POST', {}), otherSession('/publish', 'POST', {})])
  for (const response of replies) assert.equal((await data(response, 202)).running, true)
  assert.equal(dispatches(f).length, 1)
  assert.notEqual(f.value('publication/request.json').id, rejected.id)
  assert.equal(f.value('publication/request.json').contentCommit, retryHead)
  assert.equal(f.value('publication/request.json').fingerprint, rejected.fingerprint)
  assert.equal(f.value('catalogue.json').items.length, 13)
})

test('accepted dispatch with a missing response retains the reservation across two sessions', async () => {
  const { f, api, saved } = await draft()
  const otherSession = await f.session()
  f.controls.after = ({ route }) => { if (route.endsWith('/dispatches')) throw Error('lost response') }
  await data(await api('/publish', 'POST', {}), 503)
  f.controls.after = null
  const record = f.value('publication/request.json')
  const unresolved = await data(await otherSession('/publication'))
  assert.equal(unresolved.running, true)
  assert.equal(unresolved.verifying, true)
  assert.equal(unresolved.requestedCommit, saved.commit)
  assert.equal(unresolved.publishedCommit, f.published.commit)
  await Promise.all([api('/publish', 'POST', {}), otherSession('/publish', 'POST', {})])
  assert.equal(dispatches(f).length, 1)
  f.state.runs = [{ display_title: 'Publish beta ' + record.id, status: 'in_progress' }]
  const accepted = await data(await api('/publication'))
  assert.equal(accepted.running, true)
  assert.equal(accepted.verifying, false)
  const row = f.value('catalogue.json').items[0]
  await data(await otherSession('/items/' + row.id, 'DELETE', undefined, row.revision), 423)
  assert.deepEqual(f.value('deleted.json').items, [])
  assert.equal(f.value('publication/request.json').id, record.id)
})

test('expired uncertain dispatch verifies runs before retrying and never reports success from Actions alone', async () => {
  const { f, api, saved } = await draft()
  f.controls.after = ({ route }) => { if (route.endsWith('/dispatches')) throw Error('lost response') }
  await data(await api('/publish', 'POST', {}), 503)
  f.controls.after = null
  const record = f.value('publication/request.json')
  f.state.setFile('publication/request.json', { ...record, requestedAt: new Date(0).toISOString() })
  const head = f.state.head
  f.controls.before = ({ route }) => route.endsWith('/runs') ? Response.json({}, { status: 503 }) : undefined
  await data(await api('/publish', 'POST', {}), 503)
  assert.equal(f.state.head, head)
  assert.equal(dispatches(f).length, 1)
  f.controls.before = null
  f.state.runs = [{ display_title: 'Publish beta ' + record.id, status: 'completed', conclusion: 'success', updated_at: new Date().toISOString() }]
  let status = await data(await api('/publication'))
  assert.equal(status.running, true)
  assert.equal(status.pending, true)
  assert.equal(status.publishedCommit, f.published.commit)
  f.config.PUBLISHED_CONTENT_COMMIT = saved.commit
  f.config.PUBLISHED_CONTENT_FINGERPRINT = record.fingerprint
  status = await data(await api('/publication'))
  assert.equal(status.running, false)
  assert.equal(status.pending, false)
  assert.equal(status.publishedCommit, saved.commit)
})

test('a late identical delete cannot remove an identically restored bottle', async () => {
  const f = await stage(options), api = await f.session()
  const [row, other] = await data(await api('/items'))
  const path = '/items/' + row.id
  await data(await api(path, 'DELETE', undefined, row.revision))
  const tombstone = f.value('deleted.json').items[0]
  assert.equal(tombstone.revision, row.revision)
  const restored = await data(await api(path + '/restore', 'POST', { commit: tombstone.restoreCommit, revision: null }))
  assert.notEqual(restored.revision, row.revision)
  const head = f.state.head
  await data(await api(path, 'DELETE', undefined, row.revision), 409)
  await data(await api('/items/' + bottle(900).id, 'DELETE', undefined, row.revision), 404)
  assert.equal(f.state.head, head)
  const rows = await data(await api('/items'))
  assert.equal(rows.length, 12)
  assert.deepEqual(rows.find(item => item.id === other.id), other)
  assert.equal(rows.find(item => item.id === row.id).revision, restored.revision)
  assert.deepEqual(f.value('deleted.json').items, [])
})
