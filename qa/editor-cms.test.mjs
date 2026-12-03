import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, readdir, cp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { LocalCatalogueStore } from '../scripts/cms/local-store.mjs'
import { LocalMedia, imageExtension } from '../scripts/cms/local-media.mjs'
import { LocalPublisher } from '../scripts/cms/local-publisher.mjs'
import { DEFAULT_CONTACT } from '../src/utils/siteContent.js'
import { createPublicCatalogue } from '../src/utils/publicCatalogue.js'

const bytes = await readFile(new URL('../astro/public/images/tasting-1793368104770.webp', import.meta.url))
const bottle = { id: '11111111-1111-4111-8111-111111111111', name: 'Test whisky', category: 'whiskey', category_slug: 'whiskey', price_text: '25', metadata: {} }
const article = { id: 'original-article', title: 'Artikel', date: '2026-12-01', excerpt: 'Ingress', content: '<p>Text</p>' }
const seed = { menu: { sections: [{ title: 'Mat', items: [{ name: 'Rätt', price: '100kr' }] }] }, hours: { line1: 'Kontakta oss för aktuella öppettider.', extraLines: [] }, contact: DEFAULT_CONTACT, news: { items: [article] }, tastings: { items: [] } }
async function fixture(fn) {
  const root = await mkdtemp(join(tmpdir(), 'august-editor-'))
  try {
    const store = new LocalCatalogueStore(join(root, 'private'))
    await store.init([bottle]); await store.initDocuments(seed)
    await mkdir(join(root, 'astro/data'), { recursive: true }); await mkdir(join(root, 'astro/public/images/cms'), { recursive: true }); await mkdir(join(store.directory, 'build-published/site'), { recursive: true })
    const files = { catalogue: createPublicCatalogue([bottle]), menu: seed.menu, home: { hours: seed.hours }, contact: seed.contact, news: { schemaVersion: 1, items: seed.news.items }, tastings: { schemaVersion: 1, items: [] } }
    for (const [key, value] of Object.entries(files)) await writeFile(join(root, 'astro/data/' + key + '.json'), JSON.stringify(value))
    await writeFile(join(store.directory, 'build-published/site/index.html'), 'last-working')
    await fn(store, root)
  } finally { await rm(root, { recursive: true, force: true }) }
}
test('local raster uploads are immutable/deduplicated and reject unsupported or oversized bodies', async () => fixture(async store => {
  const media = new LocalMedia(store), before = await store.readDocument('news')
  const uploaded = await media.save(bytes, 'image/webp'), head = store.head()
  assert.deepEqual(await media.save(bytes, 'image/webp'), uploaded)
  assert.equal(store.head(), head)
  assert.deepEqual(await media.read(uploaded.url.split('/').at(-1)), bytes)
  assert.equal((await store.readDocument('news')).text, before.text)
  assert.throws(() => imageExtension(Buffer.from('<svg onload="alert(1)"/>'), 'image/svg+xml'), error => error.status === 415)
  assert.throws(() => imageExtension(bytes, 'image/png'), error => error.status === 415)
  assert.throws(() => imageExtension(Buffer.alloc(1024 * 1024 + 1), 'image/webp'), error => error.status === 413)
  await assert.rejects(media.read('../secret'), error => error.status === 400)
}))
test('adding editorial modules preserves existing local menu, contact and bottle history', async () => fixture(async (_, root) => {
  const legacy = new LocalCatalogueStore(join(root, 'existing-private'))
  await legacy.init([bottle]); await legacy.initDocuments({ menu: seed.menu, hours: seed.hours, contact: seed.contact })
  const contact = await legacy.readDocument('contact'), menu = await legacy.readDocument('menu'), bottleBefore = await legacy.read(bottle.id)
  await legacy.saveDocument('contact', { value: { ...contact.value, city: 'Befintlig lokal ort' }, revision: contact.revision })
  await legacy.initDocuments(seed)
  assert.equal((await legacy.readDocument('contact')).value.city, 'Befintlig lokal ort')
  assert.equal((await legacy.readDocument('menu')).text, menu.text)
  assert.equal((await legacy.read(bottle.id)).text, bottleBefore.text)
  assert.equal((await legacy.readDocument('news')).value.items[0].id, article.id)
}))
test('news saves preserve IDs, reject stale collection writes and restore deleted posts with original images', async () => fixture(async store => {
  const uploaded = await new LocalMedia(store).save(bytes, 'image/webp')
  const original = await store.readDocument('news')
  const saved = await store.saveDocument('news', { value: { items: [{ ...article, content: `<p>Text</p><img src="${uploaded.url}">` }] }, revision: original.revision })
  const commit = store.head()
  assert.ok(saved.value.items[0].content.includes('/images/cms/'))
  assert.equal(saved.value.items[0].id, article.id)
  await assert.rejects(store.saveDocument('news', { value: { items: [] }, revision: original.revision }), error => error.status === 409)
  const deleted = await store.saveDocument('news', { value: { items: [] }, revision: saved.revision })
  await store.restoreDocument('news', commit, deleted.revision)
  assert.equal((await store.readDocument('news')).text, saved.value ? JSON.stringify(saved.value, null, 2) + '\n' : '')
  assert.deepEqual(await new LocalMedia(store).read(uploaded.url.split('/').at(-1)), bytes)
}))
test('external/data image references and unsafe IDs cannot enter editorial snapshots', async () => fixture(async store => {
  const original = await store.readDocument('news'), head = store.head()
  for (const patch of [{ content: '<img src="https://api.example.invalid/picture">' }, { thumbnail: 'data:image/png;base64,abc' }, { id: '../escape' }, { date: '2026-02-31' }]) {
    await assert.rejects(store.saveDocument('news', { value: { items: [{ ...article, ...patch }] }, revision: original.revision }), error => error.status === 400)
  }
  assert.equal(store.head(), head)
}))
async function fakeBuild(input, output, siteInput) {
  const site = JSON.parse(await readFile(siteInput, 'utf8'))
  await cp(join(dirname(siteInput), 'public'), output, { recursive: true })
  await mkdir(join(output, 'dryck'), { recursive: true }); await mkdir(join(output, 'meny'), { recursive: true })
  await writeFile(join(output, 'dryck/index.html'), '<li data-bottle-id="test"></li>')
  await writeFile(join(output, 'meny/index.html'), '<p class="dyn-item__title">Rätt</p>')
  await writeFile(join(output, 'index.html'), '<script type="application/ld+json">' + JSON.stringify({ telephone: site.contact.telephone, address: { streetAddress: site.contact.street } }) + '</script>')
  for (const key of ['news', 'tastings']) for (const item of site[key].items) {
    const directory = join(output, key === 'news' ? 'news' : 'tasting', item.id)
    await mkdir(directory, { recursive: true }); await writeFile(join(directory, 'index.html'), item.content || item.details)
  }
}
test('publication includes referenced local images and complete articles without exposing draft URLs', async () => fixture(async (store, root) => {
  const uploaded = await new LocalMedia(store).save(bytes, 'image/webp'), current = await store.readDocument('news')
  await store.saveDocument('news', { value: { items: [{ ...article, content: `<img src="${uploaded.url}">` }] }, revision: current.revision })
  const source = await readFile(join(root, 'astro/data/news.json'), 'utf8')
  const publisher = new LocalPublisher(root, store, fakeBuild)
  await publisher.publish()
  const published = await readFile(join(publisher.output, 'news', article.id, 'index.html'), 'utf8')
  assert.equal(await readFile(join(root, 'astro/data/news.json'), 'utf8'), source)
  assert.ok(published.includes('/images/cms/') && !published.includes('/_cms/'))
  assert.deepEqual(await readdir(join(root, 'astro/public/images/cms')), [])
  assert.deepEqual(await readFile(join(publisher.output, 'images/cms', uploaded.url.split('/').at(-1))), bytes)
}))
test('local publication counts each removed post and added tasting', async () => fixture(async (store, root) => {
  const publisher = new LocalPublisher(root, store, fakeBuild)
  const original = await store.readDocument('news')
  const saved = await store.saveDocument('news', {
    value: { items: [article, { ...article, id: 'second-article' }] }, revision: original.revision,
  })
  await publisher.publish()
  assert.equal((await publisher.status()).pending, false)
  await store.saveDocument('news', { value: { items: [] }, revision: saved.revision })
  assert.equal((await publisher.status()).pendingCount, 2)
  const tastings = await store.readDocument('tastings')
  await store.saveDocument('tastings', {
    value: { items: [{ id: 'first-tasting', title: 'Provning', date: '2026-12-01', time: '18:30' }] },
    revision: tastings.revision,
  })
  assert.equal((await publisher.status()).pendingCount, 3)
}))
test('a missing built article preserves the source and previous publication', async () => fixture(async (store, root) => {
  const prior = await readFile(join(root, 'astro/data/news.json'), 'utf8')
  await writeFile(join(root, 'astro/public/images/cms/previous.txt'), 'previous-public-directory')
  const uploaded = await new LocalMedia(store).save(bytes, 'image/webp'), current = await store.readDocument('news')
  await store.saveDocument('news', { value: { items: [{ ...article, content: `<img src="${uploaded.url}">` }] }, revision: current.revision })
  const publisher = new LocalPublisher(root, store, async (input, output, siteInput) => {
    await fakeBuild(input, output, siteInput)
    await rm(join(output, 'news'), { recursive: true })
  })
  await assert.rejects(publisher.publish(), { code: 'ENOENT' })
  assert.equal(await readFile(join(root, 'astro/data/news.json'), 'utf8'), prior)
  assert.equal(await readFile(join(store.directory, 'build-published/site/index.html'), 'utf8'), 'last-working')
  assert.deepEqual(await readdir(join(root, 'astro/public/images/cms')), ['previous.txt'])
}))
