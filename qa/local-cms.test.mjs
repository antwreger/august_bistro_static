import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, mkdir, writeFile, cp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalCatalogueStore } from '../scripts/cms/local-store.mjs'
import { LocalPublisher } from '../scripts/cms/local-publisher.mjs'
import { createPublicCatalogue } from '../src/utils/publicCatalogue.js'

const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
const bottle = (id, name) => ({ id, category: 'whiskey', category_slug: 'whiskey', name, description: '', price_text: '25', is_active: true, metadata: { alder: '12', lagerantal: 7, destilleri: name } })
const seed = ids.map((id, index) => bottle(id, 'Test ' + index))
async function fixture(fn) {
  const root = await mkdtemp(join(tmpdir(), 'august-cms-'))
  try { const store = new LocalCatalogueStore(join(root, 'private')); await store.init(seed); await fn(store, root) }
  finally { await rm(root, { recursive: true, force: true }) }
}

test('local save makes one Git commit and preserves unrelated bottle files', async () => fixture(async store => {
  const before = await store.list(), head = store.head()
  const item = { ...before[0], price_text: '32' }
  const result = await store.save(item.id, { item, revision: item.revision })
  assert.notEqual(result.commit, head)
  assert.equal((await store.read(item.id)).row.price_text, '32')
  assert.equal((await store.read(ids[1])).revision, before[1].revision)
  assert.equal(store.git(['show', '--format=', '--name-only', 'HEAD']), 'bottles/' + item.id + '.json')
  assert.equal(store.git(['remote']), '')
}))

test('concurrent stale save fails without losing either version; retry is idempotent', async () => fixture(async store => {
  const first = await store.read(ids[0])
  const saved = await store.save(ids[0], { item: { ...first.row, price_text: '30' }, revision: first.revision })
  await assert.rejects(store.save(ids[0], { item: { ...first.row, price_text: '31' }, revision: first.revision }), error => error.status === 409)
  assert.equal((await store.read(ids[0])).row.price_text, '30')
  const retry = await store.save(ids[0], { item: { ...first.row, price_text: '30' }, revision: first.revision })
  assert.equal(retry.commit, saved.commit)
}))

test('create, hide, delete and restore use stable IDs and retain local history', async () => fixture(async store => {
  const id = '33333333-3333-4333-8333-333333333333'
  const created = await store.save(id, { item: bottle(id, 'New bottle'), revision: null })
  const hidden = await store.save(id, { item: { ...bottle(id, 'New bottle'), is_active: false }, revision: created.revision })
  const comparison = await store.historyVersion(id, created.commit)
  assert.equal(comparison.value.is_active, true)
  assert.equal(comparison.current.is_active, false)
  assert.equal(comparison.revision, hidden.revision)
  assert.equal(createPublicCatalogue(await store.list()).items.length, 2)
  await assert.rejects(store.remove(id, created.revision), error => error.status === 409)
  await store.remove(id, hidden.revision)
  assert.equal(await store.read(id), null)
  const restored = await store.restore(id, created.commit, null)
  assert.equal(restored.id, id)
  assert.equal((await store.read(id)).row.is_active, true)
  assert.ok(store.history(id).length >= 4)
}))

test('invalid stock, path traversal and missing revisions are rejected before writes', async () => fixture(async store => {
  const head = store.head()
  await assert.rejects(store.save('../secret', { item: seed[0], revision: null }), error => error.status === 400)
  await assert.rejects(store.save(ids[0], { item: { ...seed[0], metadata: { lagerantal: -1 } }, revision: 'old' }), error => error.status === 400)
  await assert.rejects(store.save(ids[0], { item: seed[0] }), error => error.status === 400)
  assert.equal(store.head(), head)
}))

test('a failed Git commit restores the original file and revision', async () => fixture(async store => {
  const current = await store.read(ids[0]), git = store.git.bind(store)
  store.git = (args, input) => { if (args[0] === 'commit') throw new Error('Simulated Git failure'); return git(args, input) }
  await assert.rejects(store.save(ids[0], { item: { ...current.row, price_text: '40' }, revision: current.revision }), /Simulated/)
  assert.equal((await store.read(ids[0])).text, current.text)
  assert.equal(git(['status', '--porcelain']), '')
}))

test('failed publication preserves both public JSON and last working build', async () => fixture(async (store, root) => {
  await mkdir(join(root, 'astro/data'), { recursive: true })
  await mkdir(join(store.directory, 'build-published/site'), { recursive: true })
  const snapshot = JSON.stringify(createPublicCatalogue(seed))
  await writeFile(join(root, 'astro/data/catalogue.json'), snapshot)
  await writeFile(join(store.directory, 'build-published/site/index.html'), 'last-working-version')
  const publisher = new LocalPublisher(root, store, async () => { throw new Error('Simulated build failure') })
  await assert.rejects(publisher.publish(), /Simulated/)
  assert.equal(await readFile(join(root, 'astro/data/catalogue.json'), 'utf8'), snapshot)
  assert.equal(await readFile(join(store.directory, 'build-published/site/index.html'), 'utf8'), 'last-working-version')
}))

test('successful publication exposes only active public fields and records published Git commit', async () => fixture(async (store, root) => {
  await mkdir(join(root, 'astro/data'), { recursive: true })
  await writeFile(join(root, 'astro/data/catalogue.json'), JSON.stringify(createPublicCatalogue(seed)))
  const publisher = new LocalPublisher(root, store, async (input, output) => {
    const snapshot = JSON.parse(await readFile(input, 'utf8'))
    assert.ok(!JSON.stringify(snapshot).includes('lagerantal'))
    await mkdir(join(output, 'dryck'), { recursive: true })
    await writeFile(join(output, 'dryck/index.html'), snapshot.items.map(item => `<li data-bottle-id="${item.id}">${item.name}</li>`).join(''))
  })
  const status = await publisher.publish()
  assert.equal(status.publishedCommit, store.head())
  assert.equal((await publisher.status()).pending, false)
}))


test('restart refuses uncommitted content after an interrupted local operation', async () => fixture(async store => {
  const current = await store.read(ids[0])
  await writeFile(store.path(ids[0]), current.text.replace('Test 0', 'Interrupted edit'))
  await assert.rejects(new LocalCatalogueStore(store.directory).init(seed), /uncommitted/)
}))

test('deleted picker uses the latest saved version, excludes restored bottles and rejects stale restoration', async () => fixture(async store => {
  const first = await store.read(ids[0])
  await store.save(ids[0], { item: { ...first.row, name: 'Latest name', is_active: false }, revision: first.revision })
  const latest = await store.read(ids[0]), unrelated = await store.read(ids[1])
  await store.remove(ids[0], latest.revision)
  const deleted = await store.deleted()
  assert.equal(deleted.length, 1)
  assert.equal(deleted[0].name, 'Latest name')
  assert.equal(store.history(ids[0])[0].restorable, false)
  await store.restore(ids[0], deleted[0].restoreCommit, null)
  assert.equal((await store.read(ids[0])).text, latest.text)
  assert.deepEqual(await store.deleted(), [])
  await assert.rejects(store.restore(ids[0], deleted[0].restoreCommit, null), error => error.status === 409)
  assert.equal((await store.read(ids[1])).text, unrelated.text)
}))

test('independent directory backup recovers content, deleted history and Git commits without the original', async () => fixture(async (store, root) => {
  const first = await store.read(ids[0])
  await store.save(ids[0], { item: { ...first.row, is_active: false }, revision: first.revision })
  const second = await store.read(ids[1])
  await store.remove(ids[1], second.revision)
  const rows = await store.list(), deleted = await store.deleted(), head = store.head()
  const backup = join(root, 'independent-backup')
  await cp(store.directory, backup, { recursive: true })
  await rm(store.directory, { recursive: true })
  const recovered = new LocalCatalogueStore(backup)
  await recovered.init([])
  assert.equal(recovered.head(), head)
  assert.deepEqual(await recovered.list(), rows)
  assert.deepEqual(await recovered.deleted(), deleted)
  assert.equal((await recovered.read(ids[0])).row.metadata.lagerantal, 7)
  await recovered.restore(ids[1], deleted[0].restoreCommit, null)
  assert.equal((await recovered.read(ids[1])).text, second.text)
}))
