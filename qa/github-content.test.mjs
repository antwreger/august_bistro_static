import test from 'node:test'
import assert from 'node:assert/strict'
import { GithubContent } from '../cloudflare/github-content.mjs'
import { fixture } from './helpers/github-fixture.mjs'

const encode = value => new TextEncoder().encode(JSON.stringify(value) + '\n')
const menuPath = 'content/menu.json', hoursPath = 'content/hours.json'

// Models Git objects and rejects non-fast-forward ref updates. No network or
// actual user content is involved. Race hooks insert another editor's commit.

test('one file edit preserves unrelated content and Git ancestry', async () => {
  const f = fixture(), snapshot = await f.client.snapshot(), before = new Map(f.files())
  const result = await f.client.commit(() => [{ path: menuPath, expected: snapshot.files.get(menuPath), bytes: encode({ title: 'Ny meny Åäö' }) }], 'Edit content menu')
  assert.notEqual(result.commit, snapshot.commit)
  assert.equal(f.value(menuPath).title, 'Ny meny Åäö')
  for (const path of [hoursPath, 'README.md']) assert.equal(f.files().get(path), before.get(path))
  const [write] = f.calls.filter(call => call.method === 'POST')
  assert.equal(f.calls.filter(call => call.method === 'POST').length, 1)
  assert.equal(write.path, '/graphql')
  assert.equal(write.body.variables.input.expectedHeadOid, snapshot.commit)
  assert.deepEqual(write.body.variables.input.fileChanges.additions.map(entry => entry.path), [menuPath])
})

test('a concurrent unrelated edit is retained when a transaction retries', async () => {
  const f = fixture(), original = await f.client.snapshot()
  f.state.race = () => f.state.setFile(hoursPath, { line1: 'Samtidig ändring' })
  await f.client.commit(() => [{ path: menuPath, expected: original.files.get(menuPath), bytes: encode({ title: 'Ny meny' }) }], 'Edit content menu')
  assert.equal(f.value(hoursPath).line1, 'Samtidig ändring')
  assert.equal(f.value(menuPath).title, 'Ny meny')
})

test('a concurrent edit to the target rejects stale data instead of overwriting it', async () => {
  const f = fixture(), original = await f.client.snapshot()
  f.state.race = () => f.state.setFile(menuPath, { title: 'Annans meny' })
  await assert.rejects(f.client.commit(() => [{ path: menuPath, expected: original.files.get(menuPath), bytes: encode({ title: 'Gammalt formulär' }) }], 'Edit content menu'), error => error.status === 409)
  assert.equal(f.value(menuPath).title, 'Annans meny')
})

test('file plus private index are committed together; creation and deletion check revisions', async () => {
  const f = fixture(), path = 'bottles/11111111-1111-4111-8111-111111111111.json'
  const result = await f.client.commit(() => [
    { path, expected: null, bytes: encode({ id: 'test', metadata: { lagerantal: 7 } }) },
    { path: 'catalogue.json', expected: null, bytes: encode({ items: ['test'] }) },
  ], 'Create beta bottle')
  const snapshot = await f.client.snapshot()
  assert.equal(snapshot.commit, result.commit)
  assert.equal((await f.client.readJson(snapshot, path)).value.metadata.lagerantal, 7)
  await assert.rejects(f.client.commit(() => [{ path, expected: null, bytes: null }], 'Delete beta bottle'), error => error.status === 409)
  await f.client.commit(() => [{ path, expected: snapshot.files.get(path), bytes: null }], 'Delete beta bottle')
  assert.equal(await f.client.read(await f.client.snapshot(), path), null)
  assert.ok(f.files().has('catalogue.json'))
})

test('public repositories, incomplete trees and unversioned writes fail closed', async () => {
  const f = fixture(), before = f.state.head
  f.state.private = false
  await assert.rejects(f.client.snapshot(), /privat/)
  f.state.private = true; f.state.truncated = true
  await assert.rejects(f.client.snapshot(), /för stort/)
  f.state.truncated = false
  for (const change of [
    { path: '../../.github/workflows/evil.yml', expected: null, bytes: encode({}) },
    { path: menuPath, bytes: encode({}) },
    { path: 'README.md', expected: null, bytes: encode({}) },
  ]) await assert.rejects(f.client.commit(() => [change], 'Invalid write'), error => error.status === 400)
  assert.equal(f.state.head, before)
  for (const repository of ['August-2.0', 'august_bistro_static']) assert.throws(() => new GithubContent({ owner: 'example', repository, token: 'secret' }))
})

test('transport/ref failures keep the old head; errors never expose credentials', async () => {
  const f = fixture(), snapshot = await f.client.snapshot()
  f.state.rejectRef = true
  await assert.rejects(f.client.commit(() => [{ path: menuPath, expected: snapshot.files.get(menuPath), bytes: encode({ title: 'Unsaved' }) }], 'Edit menu'), error => error.status === 409)
  assert.equal(f.state.head, snapshot.commit)
  const client = new GithubContent({ owner: 'example', repository: 'august-content-beta', token: 'fixture-secret', fetch: async () => { throw Error('Bearer fixture-secret') } })
  await assert.rejects(client.snapshot(), error => error.status === 503 && !error.message.includes('fixture-secret'))
})

test('unchanged content creates no extra commit; empty and oversized operations are rejected', async () => {
  const f = fixture(), snapshot = await f.client.snapshot()
  const original = await f.client.read(snapshot, menuPath)
  const result = await f.client.commit(() => [{ path: menuPath, expected: original.revision, bytes: original.bytes }], 'Edit menu')
  assert.equal(result.unchanged, true)
  assert.equal(f.state.head, snapshot.commit)
  assert.equal(f.calls.some(call => call.method === 'POST'), false)
  await assert.rejects(f.client.commit(() => [{ path: menuPath, expected: original.revision, bytes: new Uint8Array(1024 * 1024 + 1) }], 'Oversized'), error => error.status === 413)
  await assert.rejects(f.client.commit(() => [], 'Bad\nmessage'), error => error.status === 400)
})
