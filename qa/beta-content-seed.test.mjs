import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { LocalCatalogueStore } from '../scripts/cms/local-store.mjs'
import { DEFAULT_CONTACT } from '../src/utils/siteContent.js'
import { prepareBetaContent } from '../scripts/prepare-beta-content.mjs'

const row = { id: '11111111-1111-4111-8111-111111111111', name: 'Testflaska', category: 'whiskey', price_text: '25', is_active: true, metadata: { lagerantal: 7 } }
async function fixture(fn) {
  const root = await mkdtemp(join(tmpdir(), 'august-beta-seed-'))
  try {
    const projectRoot = join(root, 'project'); await mkdir(projectRoot)
    const contentRoot = join(projectRoot, '.local-cms'), destination = join(root, 'private-beta')
    const store = new LocalCatalogueStore(contentRoot)
    await store.init([row]); await store.initDocuments({ menu: { sections: [{ title: 'Mat', items: [{ name: 'Rätt', price: '10' }] }] }, hours: { line1: 'Kontakta oss för aktuella öppettider' }, contact: DEFAULT_CONTACT, news: { items: [] }, tastings: { items: [] } })
    await writeFile(join(contentRoot, '.env'), 'TOKEN=must-not-be-copied')
    await fn({ projectRoot, contentRoot, destination, store })
  } finally { await rm(root, { recursive: true, force: true }) }
}
test('private beta seed preserves IDs and revisions without changing local Git', async () => fixture(async options => {
  const { store, destination } = options, before = store.head(), source = await store.read(row.id)
  const manifest = await prepareBetaContent(options)
  assert.equal(manifest.sourceCommit, before)
  assert.equal(manifest.bottles, 1)
  assert.equal(manifest.documents.length, 5)
  assert.equal(await readFile(join(destination, 'bottles', row.id + '.json'), 'utf8'), source.text)
  assert.equal(JSON.parse(await readFile(join(destination, 'catalogue.json'), 'utf8')).items[0].metadata.lagerantal, 7)
  const names = await readdir(destination)
  assert.equal(names.includes('.env'), false)
  assert.equal(names.includes('.git'), false)
  assert.equal(store.head(), before)
  assert.equal(store.git(['remote']), '')
  assert.equal(store.git(['status', '--porcelain', '--', 'bottles', 'content', 'media']), '')
}))
test('seed cannot overwrite existing files or publish private files inside the code repo', async () => fixture(async options => {
  await assert.rejects(prepareBetaContent({ ...options, destination: join(options.projectRoot, 'public-seed') }), /utanför/)
  await mkdir(options.destination); await writeFile(join(options.destination, 'keep.txt'), 'Keep')
  await assert.rejects(prepareBetaContent(options), error => error.code === 'EEXIST')
  assert.equal(await readFile(join(options.destination, 'keep.txt'), 'utf8'), 'Keep')
}))
test('uncommitted source changes block copying instead of silently omitting data', async () => fixture(async options => {
  await writeFile(join(options.contentRoot, 'content/hours.json'), '{}')
  await assert.rejects(prepareBetaContent(options), /osparade/)
}))
