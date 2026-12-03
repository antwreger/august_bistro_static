import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, readFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalCatalogueStore } from '../scripts/cms/local-store.mjs'
import { LocalPublisher } from '../scripts/cms/local-publisher.mjs'
import { DEFAULT_CONTACT, validateSiteDocument } from '../src/utils/siteContent.js'
import { createPublicCatalogue } from '../src/utils/publicCatalogue.js'

const bottle = { id: '11111111-1111-4111-8111-111111111111', name: 'Test whisky', category: 'whiskey', category_slug: 'whiskey', price_text: '25', metadata: {} }
const seed = { menu: { sections: [{ title: 'Mat', items: [{ name: 'Rätt', price: '100kr', ingredients: 'Åäö' }, { name: 'Annan rätt', price: '150kr' }] }] }, hours: { line1: 'Kontakta oss för aktuella öppettider.', extraLines: [] }, contact: DEFAULT_CONTACT }
async function fixture(fn) {
  const root = await mkdtemp(join(tmpdir(), 'august-site-'))
  try {
    const store = new LocalCatalogueStore(join(root, 'private'))
    await store.init([bottle]); await store.initDocuments(seed)
    await fn(store, root)
  } finally { await rm(root, { recursive: true, force: true }) }
}
test('menu IDs survive edits/restart; one document commit preserves unrelated content', async () => fixture(async store => {
  const menu = await store.readDocument('menu'), hours = await store.readDocument('hours'), id = menu.value.sections[0].items[0].id
  const value = structuredClone(menu.value); value.sections[0].items[0].price = '125kr'
  await store.saveDocument('menu', { value, revision: menu.revision })
  assert.equal((await store.readDocument('menu')).value.sections[0].items[0].id, id)
  assert.equal((await store.readDocument('hours')).text, hours.text)
  assert.equal(store.git(['show', '--format=', '--name-only', 'HEAD']), 'content/menu.json')
  const head = store.head(); await store.initDocuments(seed); assert.equal(store.head(), head)
}))
test('stale saves and restores reject conflicts; history restore creates a new commit', async () => fixture(async store => {
  const original = await store.readDocument('hours'), commit = store.head()
  const saved = await store.saveDocument('hours', { value: { ...original.value, line1: 'Ny lokal text' }, revision: original.revision })
  const comparison = await store.documentHistoryVersion('hours', commit)
  assert.equal(comparison.current.line1, 'Ny lokal text')
  assert.deepEqual(comparison.value, original.value)
  assert.equal(comparison.revision, saved.revision)
  assert.equal(store.head(), saved.commit)
  await assert.rejects(store.documentHistoryVersion('hours', '0'.repeat(40)), error => error.status === 404)
  await assert.rejects(store.saveDocument('hours', { value: original.value, revision: original.revision }), error => error.status === 409)
  await store.restoreDocument('hours', commit, saved.revision)
  assert.equal((await store.readDocument('hours')).text, original.text)
  assert.notEqual(store.head(), commit)
}))
test('invalid input, missing IDs and accidental empty content cannot be saved', async () => fixture(async store => {
  const head = store.head(), menu = await store.readDocument('menu')
  for (const [key, value] of [['menu', { sections: [] }], ['hours', {}], ['contact', { ...DEFAULT_CONTACT, telephone: 'javascript:1' }]]) await assert.rejects(store.saveDocument(key, { value, revision: 'old' }), error => error.status === 400)
  await assert.rejects(store.saveDocument('menu', { value: seed.menu, revision: menu.revision }), error => error.status === 400)
  assert.equal(store.head(), head)
  assert.throws(() => store.documentPath('../secret'))
  assert.ok(!('revision' in validateSiteDocument('contact', { ...DEFAULT_CONTACT, revision: 'private' })))
}))
test('a failed content commit rolls back file/index and startup refuses dirty documents', async () => fixture(async store => {
  const current = await store.readDocument('contact'), git = store.git.bind(store)
  store.git = (args, input) => { if (args[0] === 'commit') throw Error('Simulated failure'); return git(args, input) }
  await assert.rejects(store.saveDocument('contact', { value: { ...current.value, city: 'Testort' }, revision: current.revision }), /Simulated/)
  assert.equal((await store.readDocument('contact')).text, current.text)
  assert.equal(git(['status', '--porcelain']), '')
  await writeFile(store.documentPath('contact'), current.text + ' ')
  await assert.rejects(new LocalCatalogueStore(store.directory).init([bottle]), /uncommitted/)
}))
test('unexpected menu shrinkage blocks publication before building or changing public files', async () => fixture(async (store, root) => {
  await mkdir(join(root, 'astro/data'), { recursive: true })
  const catalogue = JSON.stringify(createPublicCatalogue([bottle]))
  await writeFile(join(root, 'astro/data/catalogue.json'), catalogue)
  await writeFile(join(root, 'astro/data/menu.json'), JSON.stringify(seed.menu))
  const menu = await store.readDocument('menu')
  menu.value.sections[0].items.pop()
  await store.saveDocument('menu', { value: menu.value, revision: menu.revision })
  let built = false
  const publisher = new LocalPublisher(root, store, async () => { built = true })
  await assert.rejects(publisher.publish(), /shrinkage/)
  assert.equal(built, false)
  assert.equal(await readFile(join(root, 'astro/data/catalogue.json'), 'utf8'), catalogue)
}))
test('invalid output preserves source fixtures and the last working publication', async () => fixture(async (store, root) => {
  await mkdir(join(root, 'astro/data'), { recursive: true })
  const published = join(store.directory, 'build-published')
  await mkdir(join(published, 'site'), { recursive: true })
  const files = { catalogue: createPublicCatalogue([bottle]), menu: seed.menu, home: { hours: seed.hours }, contact: seed.contact }
  for (const [name, value] of Object.entries(files)) await writeFile(join(root, 'astro/data/' + name + '.json'), JSON.stringify(value))
  await writeFile(join(published, 'site/index.html'), 'last-working')
  await writeFile(join(published, 'publication.json'), JSON.stringify({ publishedCommit: store.head() }))
  const publisher = new LocalPublisher(root, store, async (input, output) => {
    await mkdir(join(output, 'dryck'), { recursive: true }); await mkdir(join(output, 'meny'), { recursive: true })
    await writeFile(join(output, 'dryck/index.html'), '<li data-bottle-id="test"></li>')
    await writeFile(join(output, 'meny/index.html'), '<p class="dyn-item__title">A</p><p class="dyn-item__title">B</p>')
    await writeFile(join(output, 'index.html'), '<script type="application/ld+json">' + JSON.stringify({ telephone: '123', address: { streetAddress: seed.contact.street } }) + '</script>')
  })
  await assert.rejects(publisher.publish(), /contact metadata/)
  for (const [name, value] of Object.entries(files)) assert.equal(await readFile(join(root, 'astro/data/' + name + '.json'), 'utf8'), JSON.stringify(value))
  assert.equal(await readFile(join(publisher.output, 'index.html'), 'utf8'), 'last-working')
  await rename(published, join(store.directory, 'build-previous'))
  assert.equal((await publisher.status()).pending, false)
  assert.equal(await readFile(join(publisher.output, 'index.html'), 'utf8'), 'last-working')
}))
