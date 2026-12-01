import { execFileSync } from 'node:child_process'
import { mkdir, writeFile, rm, realpath } from 'node:fs/promises'
import { resolve, relative, sep, join, isAbsolute, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LocalCatalogueStore } from './cms/local-store.mjs'
import { validateCmsDocument, documentKeys } from './cms/editor-content.mjs'

const bottlePath = /^bottles\/([a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\.json$/
const mediaPath = /^media\/[a-f0-9]{64}\.(?:png|jpg|webp)$/
const documentPath = /^content\/(menu|hours|contact|news|tastings)\.json$/
const inside = (parent, child) => { const path = relative(parent, child); return path === '' || (path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)) }

// Creates a reviewable, local seed. Does not initialize Git, create a remote,
// push files, access a database or alter the original local CMS repository.
export async function prepareBetaContent({ projectRoot, contentRoot, destination }) {
  projectRoot = await realpath(projectRoot)
  contentRoot = await realpath(contentRoot)
  destination = resolve(await realpath(dirname(resolve(destination))), basename(resolve(destination)))
  if (inside(projectRoot, destination) || inside(contentRoot, destination)) throw Error('Beta-kopian måste ligga utanför kodrepot och det lokala CMS:et.')
  const git = args => execFileSync('git', ['-C', contentRoot, ...args], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim()
  const sourceCommit = git(['rev-parse', 'HEAD'])
  if (git(['status', '--porcelain', '--', 'bottles', 'content', 'media'])) throw Error('Lokalt innehåll har osparade filändringar. Granska dem före kopiering.')
  const entries = git(['ls-tree', '-r', sourceCommit]).split('\n').map(line => {
    const match = line.match(/^(\d+) (\w+) ([a-f0-9]{40})\t(.+)$/)
    return match && { mode: match[1], type: match[2], sha: match[3], path: match[4] }
  }).filter(entry => entry && (bottlePath.test(entry.path) || mediaPath.test(entry.path) || documentPath.test(entry.path)))
  const store = new LocalCatalogueStore(contentRoot)
  const documents = new Set(), rows = [], files = []
  for (const entry of entries) {
    if (entry.mode !== '100644' || entry.type !== 'blob') throw Error('Beta-innehållet får inte innehålla länkar eller körbara filer.')
    const bytes = execFileSync('git', ['-C', contentRoot, 'show', `${sourceCommit}:${entry.path}`], { maxBuffer: 2 * 1024 * 1024 })
    const bottle = entry.path.match(bottlePath), document = entry.path.match(documentPath)
    if (bottle) {
      const row = JSON.parse(bytes.toString('utf8'))
      if (row.id !== bottle[1]) throw Error('Flask-ID och filnamn skiljer sig.')
      store.validate(row); rows.push(row)
    } else if (document) {
      validateCmsDocument(document[1], JSON.parse(bytes.toString('utf8')))
      documents.add(document[1])
    }
    if (bytes.length > 1024 * 1024) throw Error('Innehållsfilen överskrider 1 MB.')
    files.push({ path: entry.path, bytes })
  }
  if (!rows.length || !documentKeys.every(key => documents.has(key))) throw Error('Beta-innehållet är ofullständigt.')
  const manifest = { schemaVersion: 1, sourceCommit, bottles: rows.length, documents: [...documents].sort(), media: files.filter(file => mediaPath.test(file.path)).length, copiedFiles: files.length, history: 'Separate beta history; original local Git history is unchanged.' }
  // mkdir without recursive prevents overwriting an existing seed or data.
  await mkdir(destination)
  try {
    for (const file of files) {
      await mkdir(join(destination, file.path, '..'), { recursive: true })
      await writeFile(join(destination, file.path), file.bytes, { flag: 'wx' })
    }
    await writeFile(join(destination, 'catalogue.json'), JSON.stringify({ schemaVersion: 1, items: rows }, null, 2) + '\n')
    await writeFile(join(destination, 'deleted.json'), '{"items":[]}\n')
    await writeFile(join(destination, 'SEED_MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n')
    await writeFile(join(destination, 'README.md'), '# August Bistro – privat beta-innehåll\n\nEndast isolerad betamiljö. Innehåller privata administrativa data och får inte göras publikt.\n\nEn JSON-fil per flaska; separata dokument i content/ och hashnamngivna bilder i media/. Sparning och publicering är separata operationer. Ingen databas eller produktionsanslutning.\n\nDen lokala källans Git-historik ligger kvar oförändrad på datorn. Denna kopia startar en separat betahistorik; den är inte en fullständig backup.\n')
    return manifest
  } catch (error) {
    await rm(destination, { recursive: true, force: true })
    throw error
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projectRoot = process.cwd(), destination = process.argv[2]
  if (!destination) throw Error('Ange en ny destinationskatalog utanför projektet.')
  const manifest = await prepareBetaContent({ projectRoot, contentRoot: resolve(process.env.CMS_DATA_DIR || '.local-cms'), destination })
  console.log(JSON.stringify({ destination: resolve(destination), ...manifest }, null, 2))
}
