import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { imageSources } from './editor-content.mjs'
import { LocalMedia } from './local-media.mjs'

export async function prepareEditorialPublication(root, store, stage, docs) {
  const publicDir = join(stage, 'public')
  try { await cp(join(root, 'astro/public'), publicDir, { recursive: true }) }
  catch (error) { if (error.code !== 'ENOENT') throw error; await mkdir(publicDir, { recursive: true }) }
  if (!docs.news && !docs.tastings) return

  // Only current references are published. Old/private images stay in local Git.
  const mediaDir = join(publicDir, 'images/cms')
  await rm(mediaDir, { recursive: true, force: true })
  await mkdir(mediaDir, { recursive: true })
  const media = new LocalMedia(store)
  for (const key of ['news', 'tastings']) {
    for (const item of docs[key]?.items || []) {
      for (const src of imageSources(item)) {
        if (src.startsWith('/images/cms/')) {
          const name = src.slice('/images/cms/'.length)
          await writeFile(join(mediaDir, name), await media.read(name))
        } else await readFile(join(publicDir, src.slice(1)))
      }
    }
  }
}
