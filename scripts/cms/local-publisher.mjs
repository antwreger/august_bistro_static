import { readFile, writeFile, rename, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { prepareEditorialPublication } from './editor-publication.mjs'
import { validatePublicationOutput } from './publication-output.mjs'
import { createPublicCatalogue } from '../../src/utils/publicCatalogue.js'
import { countPublicationChanges } from '../../src/utils/cmsPublicationChanges.js'

const run = promisify(execFile)
const readJson = async path => JSON.parse(await readFile(path, 'utf8'))
const menuCount = menu => menu.sections.reduce((sum, section) => sum + section.items.length, 0)
const editorialKeys = ['news', 'tastings']

async function moveIfPresent(from, to) {
  try {
    await rename(from, to)
    return true
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return false
  }
}

export class LocalPublisher {
  constructor(root, store, build) {
    this.root = resolve(root)
    this.store = store
    this.published = join(store.directory, 'build-published')
    this.previous = join(store.directory, 'build-previous')
    this.output = join(this.published, 'site')
    this.build = build || (async (input, output, siteInput) => {
      await run(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--config', 'astro.config.mjs', '--outDir', output], {
        cwd: this.root, maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CMS_CATALOGUE_SNAPSHOT: input, CMS_SITE_SNAPSHOT: siteInput || '', CMS_PUBLIC_DIR: siteInput ? join(dirname(siteInput), 'public') : '', CMS_BUILD_CACHE_DIR: join(dirname(input), 'cache') },
      })
    })
  }

  async publication() {
    const file = join(this.published, 'publication.json')
    try {
      return await readJson(file)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    // Recover the last complete build if the process stopped between renames.
    return await moveIfPresent(this.previous, this.published) ? readJson(file) : {}
  }

  async status() {
    const previous = await this.publication()
    const savedCommit = this.store.head()
    const pending = savedCommit !== previous.publishedCommit
    let pendingCount = null
    if (pending && /^[a-f0-9]{40}$/.test(previous.publishedCommit || '')) {
      try {
        const changes = this.store.git(['diff', '--name-status', '--no-renames', previous.publishedCommit, savedCommit, '--', 'bottles', 'content'])
        const statusByPath = new Map(changes.split('\n').filter(Boolean).map(line => {
          const [status, path] = line.split('\t')
          return [path, status]
        }))
        pendingCount = await countPublicationChanges([...statusByPath.keys()], path => {
          const status = statusByPath.get(path)
          const read = commit => JSON.parse(this.store.git(['show', commit + ':' + path]))
          return [status === 'A' ? null : read(previous.publishedCommit), status === 'D' ? null : read(savedCommit)]
        })
      } catch { /* The published commit may be unavailable after a local restore. */ }
    }
    return { ...previous, savedCommit, pending, pendingCount }
  }

  async fallbackCounts(docs) {
    const fixture = key => readJson(join(this.root, 'astro/data', key + '.json'))
    const counts = { bottles: (await fixture('catalogue')).items.length }
    if (docs.menu) counts.menu = menuCount(await fixture('menu'))
    for (const key of editorialKeys) {
      if (docs[key]) counts[key] = (await fixture(key)).items.length
    }
    return counts
  }

  publish() {
    return this.store.serial(async () => {
      if (this.store.git(['status', '--porcelain', '--', 'bottles', 'content', 'media']).trim()) throw new Error('Uncommitted private content must be reviewed before publishing.')
      const commit = this.store.head()
      const keys = ['menu', 'hours', 'contact', ...editorialKeys]
      const docs = Object.fromEntries(await Promise.all(keys.map(async key => [key, (await this.store.readDocument(key))?.value])))
      if (Object.values(docs).some(Boolean) && !['menu', 'hours', 'contact'].every(key => docs[key])) throw new Error('Incomplete site content.')
      const previous = (await this.publication()).counts || await this.fallbackCounts(docs)
      const snapshot = createPublicCatalogue(await this.store.list(), { source: 'local Git ' + commit, previous: { items: Array(previous.bottles) }, allowCountIncrease: true })
      const counts = { bottles: snapshot.items.length }
      if (docs.menu) {
        counts.menu = menuCount(docs.menu)
        if (counts.menu < previous.menu * .8) throw new Error('Unexpected menu shrinkage.')
      }
      for (const key of editorialKeys) {
        if (!docs[key]) continue
        counts[key] = docs[key].items.length
        if (previous[key] - counts[key] > Math.max(1, previous[key] * .2)) throw new Error('Unexpected ' + key + ' shrinkage.')
      }

      const stage = await mkdtemp(join(this.store.directory, 'build-'))
      const input = join(stage, 'catalogue.json')
      const siteInput = docs.menu ? join(stage, 'site-content.json') : undefined
      const candidate = join(stage, 'candidate')
      const output = join(candidate, 'site')
      const state = { publishedCommit: commit, publishedAt: new Date().toISOString(), lastError: null, counts }
      try {
        await writeFile(input, JSON.stringify(snapshot))
        if (siteInput) {
          await prepareEditorialPublication(this.root, this.store, stage, docs)
          await writeFile(siteInput, JSON.stringify(docs))
        }
        await mkdir(candidate)
        await this.build(input, output, siteInput)
        await validatePublicationOutput(output, counts, docs)
        await writeFile(join(candidate, 'publication.json'), JSON.stringify(state, null, 2) + '\n')

        await rm(this.previous, { recursive: true, force: true })
        const hadPrevious = await moveIfPresent(this.published, this.previous)
        try {
          await rename(candidate, this.published)
        } catch (error) {
          if (hadPrevious) await rename(this.previous, this.published)
          throw error
        }
        return { ...state, savedCommit: commit, pending: false, count: counts.bottles }
      } finally {
        await rm(stage, { recursive: true, force: true })
      }
    })
  }
}
