import { randomUUID } from 'node:crypto'
import { readFile, writeFile, rename, mkdir, readdir, unlink, access } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { validateCmsDocument as validateSiteDocument, documentKeys } from './editor-content.mjs'
import { spawnSync } from 'node:child_process'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function cmsError(status, message) { return Object.assign(new Error(message), { status }) }

export class LocalCatalogueStore {
  constructor(directory) {
    this.directory = resolve(directory)
    this.queue = Promise.resolve()
  }
  git(args, input) {
    const result = spawnSync('git', ['-C', this.directory, ...args], { input, encoding: 'utf8' })
    if (result.status !== 0) throw new Error('Local Git operation failed: ' + result.stderr.trim())
    return result.stdout.trim()
  }
  async init(seed) {
    await mkdir(join(this.directory, 'bottles'), { recursive: true })
    try { await access(join(this.directory, '.git')) } catch {
      this.git(['init', '-b', 'main'])
      this.git(['config', 'user.name', 'August CMS Local'])
      this.git(['config', 'user.email', 'cms@localhost'])
      // Only public known data is seeded; private stock and hidden items are not guessed.
      for (const row of seed) await writeFile(this.path(row.id), this.encode({ ...row, is_active: true }))
      await writeFile(join(this.directory, '.gitignore'), 'build-*/\npublication.json\n*.tmp\n')
      this.git(['add', '.gitignore', 'bottles'])
      this.git(['commit', '-m', 'Initialize isolated local catalogue'])
    }
    if (this.git(['remote']).trim()) throw new Error('Local CMS storage must not have a Git remote.')
    if (this.git(['status', '--porcelain', '--', 'bottles', 'content', 'media']).trim()) throw new Error('Local CMS content has uncommitted changes. Review or restore the local Git files before starting.')
  }
  path(id) {
    if (!uuid.test(id)) throw cmsError(400, 'Ogiltigt flask-ID.')
    return join(this.directory, 'bottles', id + '.json')
  }
  encode(row) { return JSON.stringify(row, null, 2) + '\n' }
  async read(id) {
    let text
    try { text = await readFile(this.path(id), 'utf8') } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    const row = JSON.parse(text)
    if (row.id !== id) throw new Error('Bottle file and ID do not match.')
    return { row, text, revision: this.git(['hash-object', '--stdin'], text) }
  }
  async list() {
    const files = (await readdir(join(this.directory, 'bottles'))).filter(name => name.endsWith('.json')).sort()
    return Promise.all(files.map(async name => {
      const item = await this.read(name.slice(0, -5))
      return { ...item.row, revision: item.revision }
    }))
  }
  head() { return this.git(['rev-parse', 'HEAD']) }
  serial(operation) {
    const next = this.queue.then(operation)
    this.queue = next.catch(() => {})
    return next
  }
  validate(item) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || !['whiskey', 'rum'].includes(item.category) || typeof item.is_active !== 'boolean' || item.price_text == null || item.price_text === '' || !Number.isFinite(Number(item.price_text)) || Number(item.price_text) < 0 || !item.metadata || typeof item.metadata !== 'object' || Array.isArray(item.metadata)) throw cmsError(400, 'Kontrollera namn, kategori och pris.')
    const stock = item.metadata.lagerantal
    if (stock !== '' && stock != null && (!Number.isInteger(Number(stock)) || Number(stock) < 0)) throw cmsError(400, 'Antal på lager måste vara ett heltal som är minst noll.')
    for (const value of Object.values(item.metadata)) if (value != null && !['string', 'number'].includes(typeof value)) throw cmsError(400, 'Ogiltigt innehåll i flaskans datafält.')
  }
  save(id, { item, revision } = {}) {
    return this.serial(async () => {
      this.path(id)
      this.validate(item)
      if (revision !== null && typeof revision !== 'string') throw cmsError(400, 'Flaskans version saknas.')
      const current = await this.read(id)
      const row = { ...(current?.row || {}), id, category: item.category, category_slug: item.category,
        name: item.name.trim(), description: item.description || '', price_text: String(item.price_text),
        is_active: item.is_active, metadata: { ...(current?.row.metadata || {}), ...item.metadata } }
      delete row.metadata['ålder']; delete row.metadata['rökighet']; delete row.metadata['importör']
      const text = this.encode(row)
      if ((current && current.revision !== revision) || (!current && revision !== null)) {
        if (current?.text === text) return { id, revision: current.revision, commit: this.head() }
        throw cmsError(409, 'Flaskan har ändrats eller tagits bort. Ladda om listan innan du försöker igen.')
      }
      if (current?.text === text) return { id, revision: current.revision, commit: this.head() }
      await this.writeAndCommit(id, text, current, current ? 'Edit bottle ' : 'Create bottle ')
      return { id, revision: (await this.read(id)).revision, commit: this.head() }
    })
  }
  remove(id, revision) {
    return this.serial(async () => {
      const current = await this.read(id)
      if (!current) throw cmsError(404, 'Flaskan finns inte.')
      if (!revision || revision !== current.revision) throw cmsError(409, 'Flaskan har ändrats. Ladda om innan du tar bort den.')
      if ((await this.list()).length <= 1) throw cmsError(409, 'Den sista flaskan får inte tas bort.')
      await this.writeAndCommit(id, null, current, 'Delete bottle ')
      return { id, commit: this.head() }
    })
  }
  async writeAndCommit(id, text, current, message) {
    const path = this.path(id), relative = 'bottles/' + id + '.json'
    try {
      if (text === null) await unlink(path)
      else { await writeFile(path + '.tmp', text); await rename(path + '.tmp', path) }
      this.git(['add', '--', relative])
      this.git(['commit', '-m', message + id])
    } catch (error) {
      this.git(['reset', 'HEAD', '--', relative])
      if (current) await writeFile(path, current.text)
      else await unlink(path).catch(() => {})
      throw error
    }
  }
  history(id) {
    this.path(id)
    const relative = 'bottles/' + id + '.json'
    const log = this.git(['log', '--format=%H%x09%aI%x09%s', '--', relative])
    return log ? log.split('\n').map(line => {
      const [commit, date, message] = line.split('\t')
      return { commit, date, message, restorable: !!this.git(['ls-tree', '--name-only', commit, '--', relative]) }
    }) : []
  }
  async historyVersion(id, commit) {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw cmsError(400, 'Ogiltig historikversion.')
    const entry = this.history(id).find(version => version.commit === commit && version.restorable)
    if (!entry) throw cmsError(404, 'Historikversionen finns inte för flaskan.')
    const current = await this.read(id)
    if (!current) throw cmsError(404, 'Flaskan finns inte.')
    const value = JSON.parse(this.git(['show', entry.commit + ':bottles/' + id + '.json']))
    return { current: current.row, value, revision: current.revision }
  }
  async deleted() {
    const paths = this.git(['log', '--diff-filter=D', '--format=', '--name-only', '--', 'bottles'])
    const deleted = []
    for (const relative of new Set(paths.split('\n').filter(Boolean))) {
      const id = relative.replace(/^bottles\//, '').replace(/\.json$/, '')
      if (!uuid.test(id) || await this.read(id)) continue
      const history = this.history(id)
      const version = history.find(entry => entry.restorable)
      if (!version) continue
      const row = JSON.parse(this.git(['show', version.commit + ':' + relative]))
      deleted.push({ id, name: row.name, category: row.category, deletedAt: history[0].date, restoreCommit: version.commit })
    }
    return deleted
  }
  restore(id, commit, revision) {
    return this.serial(async () => {
      if (!/^[0-9a-f]{40}$/.test(commit)) throw cmsError(400, 'Ogiltig historikversion.')
      this.path(id)
      if (!this.history(id).some(entry => entry.commit === commit)) throw cmsError(400, 'Versionen tillhör inte denna flaska.')
      const current = await this.read(id)
      if ((current && current.revision !== revision) || (!current && revision !== null)) throw cmsError(409, 'Flaskan har ändrats. Ladda om innan återställning.')
      let text, row
      try { text = this.git(['show', commit + ':bottles/' + id + '.json']) + '\n'; row = JSON.parse(text) } catch { throw cmsError(400, 'Denna version innehåller ingen flaska att återställa.') }
      if (row.id !== id) throw cmsError(400, 'Historikens flask-ID stämmer inte.')
      this.validate(row)
      if (current?.text !== text) await this.writeAndCommit(id, text, current, 'Restore bottle ')
      return { id, revision: (await this.read(id)).revision, commit: this.head() }
    })
  }
  documentPath(key) {
    if (!documentKeys.includes(key)) throw cmsError(400, 'Ogiltig innehållstyp.')
    return join(this.directory, 'content', key + '.json')
  }
  async readDocument(key, options) {
    let text
    try { text = await readFile(this.documentPath(key), 'utf8') } catch (error) { if (error.code === 'ENOENT') return null; throw error }
    return { value: validateSiteDocument(key, JSON.parse(text), options), revision: this.git(['hash-object', '--stdin'], text), text }
  }
  async initDocuments(seed) {
    await mkdir(join(this.directory, 'content'), { recursive: true })
    const pending = []
    for (const key of documentKeys) {
      if (seed[key] == null) continue
      if (await this.readDocument(key)) continue
      const value = key === 'menu' ? { sections: seed.menu.sections.map(section => ({ ...section, id: section.id || randomUUID(), items: section.items.map(item => ({ ...item, id: item.id || randomUUID() })) })) } : seed[key]
      pending.push({ key, text: this.encode(validateSiteDocument(key, value)) })
    }
    if (!pending.length) return
    try {
      for (const entry of pending) await writeFile(this.documentPath(entry.key), entry.text)
      this.git(['add', '--', ...pending.map(entry => 'content/' + entry.key + '.json')])
      this.git(['commit', '-m', 'Initialize local menu, hours and contact'])
    } catch (error) {
      this.git(['reset', 'HEAD', '--', 'content'])
      for (const entry of pending) await unlink(this.documentPath(entry.key)).catch(() => {})
      throw error
    }
  }

  saveDocument(key, { value, revision } = {}, message = 'Edit content ') {
    return this.serial(async () => {
      let clean
      try { clean = validateSiteDocument(key, value) } catch (error) { throw cmsError(400, error.message) }
      const current = await this.readDocument(key)
      if (!current) throw cmsError(404, 'Innehållet finns inte.')
      if (typeof revision !== 'string') throw cmsError(400, 'Innehållets version saknas.')
      if (key === 'menu' && clean.sections.some(section => !section.id || section.items.some(item => !item.id))) throw cmsError(400, 'Menyns stabila ID:n saknas. Ladda om redigeraren.')
      const text = this.encode(clean)
      if (revision !== current.revision && text !== current.text) throw cmsError(409, 'Innehållet har ändrats. Dina ändringar finns kvar; ladda om innan du försöker igen.')
      if (text !== current.text) {
        const path = this.documentPath(key), relative = 'content/' + key + '.json'
        try {
          await writeFile(path + '.tmp', text); await rename(path + '.tmp', path)
          this.git(['add', '--', relative]); this.git(['commit', '-m', message + key])
        } catch (error) {
          this.git(['reset', 'HEAD', '--', relative]); await writeFile(path, current.text); throw error
        }
      }
      return { value: clean, revision: (await this.readDocument(key)).revision, commit: this.head() }
    })
  }
  documentHistory(key) {
    this.documentPath(key)
    const log = this.git(['log', '--format=%H%x09%aI', '--', 'content/' + key + '.json'])
    return log ? log.split('\n').map(line => { const [commit, date] = line.split('\t'); return { commit, date, restorable: true } }) : []
  }
  async documentHistoryVersion(key, commit) {
    if (!/^[0-9a-f]{40}$/.test(commit)) throw cmsError(400, 'Ogiltig historikversion.')
    const entry = this.documentHistory(key).find(version => version.commit === commit)
    if (!entry) throw cmsError(404, 'Historikversionen finns inte för innehållet.')
    const current = await this.readDocument(key)
    if (!current) throw cmsError(404, 'Innehållet finns inte.')
    const value = JSON.parse(this.git(['show', entry.commit + ':content/' + key + '.json']))
    return { current: current.value, value, revision: current.revision }
  }
  restoreDocument(key, commit, revision) {
    if (!/^[0-9a-f]{40}$/.test(commit) || !this.documentHistory(key).some(entry => entry.commit === commit)) throw cmsError(400, 'Ogiltig historikversion.')
    const value = JSON.parse(this.git(['show', commit + ':content/' + key + '.json']))
    return this.saveDocument(key, { value, revision }, 'Restore content ')
  }

}
