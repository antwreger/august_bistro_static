import { readFile } from 'node:fs/promises'
import { resolve, relative, sep } from 'node:path'
import { LocalCatalogueStore } from './cms/local-store.mjs'
import { LocalPublisher } from './cms/local-publisher.mjs'
import { createLocalCmsServer } from './cms/local-server.mjs'

const root = process.cwd()
const snapshot = JSON.parse(await readFile(resolve(root, 'astro/data/catalogue.json'), 'utf8'))
const directory = resolve(process.env.CMS_DATA_DIR || '.local-cms')
const inside = relative(root, directory)
if (!inside.startsWith('..' + sep) && inside !== '..' && inside.split(sep)[0] !== '.local-cms') {
  throw new Error('Private CMS storage inside the project must be in .local-cms/, which the dev server blocks.')
}
const store = new LocalCatalogueStore(directory)
await store.init(snapshot.items)
const menu = JSON.parse(await readFile(resolve(root, 'astro/data/menu.json'), 'utf8'))
const home = JSON.parse(await readFile(resolve(root, 'astro/data/home.json'), 'utf8'))
const contact = JSON.parse(await readFile(resolve(root, 'astro/data/contact.json'), 'utf8'))
const news = JSON.parse(await readFile(resolve(root, 'astro/data/news.json'), 'utf8'))
const tastings = JSON.parse(await readFile(resolve(root, 'astro/data/tastings.json'), 'utf8'))
await store.initDocuments({ menu, hours: home.hours, contact, news, tastings })
const publisher = new LocalPublisher(root, store)
const server = createLocalCmsServer({ store, publisher, ...(process.env.CMS_ORIGIN ? { origins: [process.env.CMS_ORIGIN] } : {}) })
server.listen(Number(process.env.CMS_PORT || 8787), '127.0.0.1', () => {
  console.log('Local Git/JSON CMS: http://127.0.0.1:' + server.address().port)
  console.log('Open the Astro preview at /ab-admin-portal. Local-only session; not production authentication.')
  console.log('Private local content: ' + store.directory + ' (no Git remote)')
})
