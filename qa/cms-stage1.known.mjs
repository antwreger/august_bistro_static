import test from 'node:test'
import assert from 'node:assert/strict'
import { bottle, data, stage } from './helpers/cms-stage1.mjs'

test('rejected dispatch must not leave the CMS in a running state', async () => {
  const f = await stage({ size: 12 }), api = await f.session(), item = bottle(901)
  const saved = await data(await api('/items/' + item.id, 'PUT', { item, revision: null }))
  // GitHub rejects the inputs before starting a job. The CMS still returns 503.
  f.controls.before = ({ route }) => route.endsWith('/dispatches') ? Response.json({}, { status: 422 }) : undefined
  await data(await api('/publish', 'POST', {}), 503)
  const record = f.value('publication/request.json')
  assert.equal(record.contentCommit, saved.commit)
  assert.equal(f.value('catalogue.json').items.length, 13)
  const status = await data(await api('/publication'))
  assert.equal(status.publishedCommit, f.published.commit)
  assert.equal(status.pending, true)
  assert.equal(status.running, false)
})

test('retry after a committed delete with lost response must confirm the deletion', async () => {
  const f = await stage({ size: 12 }), api = await f.session()
  const [item] = await data(await api('/items'))
  const path = '/items/' + item.id
  f.controls.after = ({ route }) => { if (route === '/graphql') throw Error('Response lost after commit') }
  await data(await api(path, 'DELETE', undefined, item.revision), 503)
  const head = f.state.head
  assert.ok(!f.files().has('bottles/' + item.id + '.json'))
  assert.equal(f.value('catalogue.json').items.length, 11)
  assert.deepEqual(f.value('deleted.json').items.map(row => row.id), [item.id])
  f.controls.after = null
  const retry = await api(path, 'DELETE', undefined, item.revision)
  assert.equal(f.state.head, head)
  assert.equal(retry.status, 200)
})
