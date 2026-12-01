import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { imageSources } from './editor-content.mjs'
import { LocalMedia } from './local-media.mjs'

export async function prepareEditorialPublication(root, store, stage, docs, updates, commit) {
  const publicDir = join(stage, 'public')
  try { await cp(join(root, 'astro/public'), publicDir, { recursive: true }) }
  catch (error) { if (error.code !== 'ENOENT') throw error; await mkdir(publicDir, { recursive: true }) }
  const hasEditorial = !!(docs.news || docs.tastings)
  if (!hasEditorial) return false
  // Only current references are published. Old/private images stay in local Git.
  const mediaDir = join(publicDir, 'images/cms')
  await rm(mediaDir, { recursive: true, force: true }); await mkdir(mediaDir, { recursive: true })
  const media = new LocalMedia(store)
  for (const key of ['news', 'tastings']) {
    if (!docs[key]) continue
    const target = join(root, 'astro/data', key + '.json'), previous = await readFile(target, 'utf8')
    const before = JSON.parse(previous), items = docs[key].value.items
    if (before.items.length - items.length > Math.max(1, before.items.length * .2)) throw new Error('Unexpected ' + key + ' shrinkage.')
    for (const item of items) for (const src of imageSources(item)) {
      if (src.startsWith('/images/cms/')) await writeFile(join(mediaDir, src.slice('/images/cms/'.length)), await media.read(src.slice('/images/cms/'.length)))
      else await readFile(join(publicDir, src.slice(1)))
    }
    updates.push({ target, previous, text: JSON.stringify({ ...before, items, localCmsCommit: commit }, null, 2) + '\n' })
  }
  return true
}
