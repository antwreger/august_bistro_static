import { readFile, writeFile, rename, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { prepareEditorialPublication } from './editor-publication.mjs'
import { createPublicCatalogue } from '../../src/utils/publicCatalogue.js'

const run = promisify(execFile)
export class LocalPublisher {
  constructor(root, store, build) {
    this.root = resolve(root)
    this.store = store
    this.stateFile = join(store.directory, 'publication.json')
    this.build = build || (async (input, output, siteInput) => {
      await run(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--config', 'astro.config.mjs', '--outDir', output], {
        cwd: this.root, maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', CMS_CATALOGUE_SNAPSHOT: input, CMS_SITE_SNAPSHOT: siteInput || '', CMS_PUBLIC_DIR: siteInput ? join(dirname(siteInput), 'public') : '', CMS_BUILD_CACHE_DIR: join(dirname(input), 'cache') },
      })
    })
  }
  async status() {
    let previous = {}
    try { previous = JSON.parse(await readFile(this.stateFile, 'utf8')) } catch (error) { if (error.code !== 'ENOENT') throw error }
    const savedCommit = this.store.head()
    return { ...previous, savedCommit, pending: savedCommit !== previous.publishedCommit }
  }
  publish() {
    return this.store.serial(async () => {
      const target = join(this.root, 'astro/data/catalogue.json'), output = join(this.root, 'dist-astro')
      if (this.store.git(['status', '--porcelain', '--', 'bottles', 'content', 'media']).trim()) throw new Error('Uncommitted private content must be reviewed before publishing.')
      const previousText = await readFile(target, 'utf8')
      const previous = JSON.parse(previousText)
      const commit = this.store.head()
      const snapshot = createPublicCatalogue(await this.store.list(), { source: 'local Git ' + commit, previous })
      const stage = await mkdtemp(join(this.store.directory, 'build-'))
      const input = join(stage, 'catalogue.json'), candidate = join(stage, 'site'), backup = join(stage, 'previous-site')
      const updates = [{ target, text: JSON.stringify(snapshot, null, 2) + '\n', previous: previousText }]
      let movedPrevious = false, movedCandidate = false, hasEditorial = false, installedMedia = false, hadMedia = false
      const publicMedia = join(this.root, 'astro/public/images/cms'), previousMedia = join(stage, 'previous-media')
      const replaced = []
      try {
        await writeFile(input, JSON.stringify(snapshot, null, 2) + '\n')
        const docs = Object.fromEntries(await Promise.all(['menu', 'hours', 'contact', 'news', 'tastings'].map(async key => [key, await this.store.readDocument(key)])))
        if (Object.values(docs).some(Boolean)) {
          if (!['menu', 'hours', 'contact'].every(key => docs[key])) throw new Error('Incomplete site content.')
          const publicMenu = JSON.parse(await readFile(join(this.root, 'astro/data/menu.json'), 'utf8'))
          const beforeCount = publicMenu.sections.reduce((sum, section) => sum + section.items.length, 0)
          const afterCount = docs.menu.value.sections.reduce((sum, section) => sum + section.items.length, 0)
          if (beforeCount && afterCount < beforeCount * .8) throw new Error('Unexpected menu shrinkage.')
          hasEditorial = await prepareEditorialPublication(this.root, this.store, stage, docs, updates, commit)
          await writeFile(join(stage, 'site-content.json'), JSON.stringify(Object.fromEntries(Object.entries(docs).filter(([, doc]) => doc).map(([key, doc]) => [key, doc.value]))))
          for (const [file, value] of [['menu', { ...publicMenu, ...docs.menu.value, localCmsCommit: commit }], ['home', { ...JSON.parse(await readFile(join(this.root, 'astro/data/home.json'), 'utf8')), hours: docs.hours.value, localCmsCommit: commit }], ['contact', docs.contact.value]]) {
            const path = join(this.root, 'astro/data/' + file + '.json')
            updates.push({ target: path, text: JSON.stringify(value, null, 2) + '\n', previous: await readFile(path, 'utf8') })
          }
        }
        await this.build(input, candidate, docs.menu ? join(stage, 'site-content.json') : undefined)
        // A successful process must actually have generated a complete public catalogue.
        const built = await readFile(join(candidate, 'dryck/index.html'), 'utf8')
        if ((built.match(/data-bottle-id=/g) || []).length !== snapshot.items.length) throw new Error('Built catalogue does not match the saved bottles.')
        if (docs.menu) {
          const menuHtml = await readFile(join(candidate, 'meny/index.html'), 'utf8')
          const expected = docs.menu.value.sections.reduce((sum, section) => sum + section.items.length, 0)
          if ((menuHtml.match(/class="dyn-item__title"/g) || []).length !== expected) throw new Error('Built menu does not match saved content.')
          const homeHtml = await readFile(join(candidate, 'index.html'), 'utf8')
          const schema = JSON.parse(homeHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')
          if (schema.telephone !== docs.contact.value.telephone || schema.address?.streetAddress !== docs.contact.value.street) throw new Error('Built contact metadata does not match saved content.')
        }
        if (hasEditorial) {
          for (const key of ['news', 'tastings']) if (docs[key]) for (const item of docs[key].value.items) {
            await readFile(join(candidate, key === 'news' ? 'news' : 'tasting', item.id, 'index.html'))
          }
        }
        try { await rename(output, backup); movedPrevious = true } catch (error) { if (error.code !== 'ENOENT') throw error }
        await rename(candidate, output); movedCandidate = true
        if (hasEditorial) {
          await mkdir(join(this.root, 'astro/public/images'), { recursive: true })
          try { await rename(publicMedia, previousMedia); hadMedia = true } catch (error) { if (error.code !== 'ENOENT') throw error }
          await rename(join(stage, 'public/images/cms'), publicMedia); installedMedia = true
        }
        for (const update of updates) {
          await writeFile(update.target + '.tmp', update.text)
          await rename(update.target + '.tmp', update.target); replaced.push(update)
        }
        const state = { publishedCommit: commit, publishedAt: new Date().toISOString(), lastError: null }
        await writeFile(this.stateFile + '.tmp', JSON.stringify(state, null, 2) + '\n')
        await rename(this.stateFile + '.tmp', this.stateFile)
        return { ...state, savedCommit: commit, pending: false, count: snapshot.items.length }
      } catch (error) {
        if (installedMedia) await rm(publicMedia, { recursive: true, force: true })
        if (hadMedia) await rename(previousMedia, publicMedia)
        if (movedCandidate) await rm(output, { recursive: true, force: true })
        if (movedPrevious) await rename(backup, output)
        for (const update of replaced.reverse()) await writeFile(update.target, update.previous)
        throw error
      } finally {
        await rm(stage, { recursive: true, force: true })
      }
    })
  }
}
