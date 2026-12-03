import { DASHBOARD_TEST_BRANCH } from './github-content.mjs'
import { fail, uuid, encode, blobSha, bottleValue, documentValue, imageExtension, hex } from './validation.mjs'

export class HostedStore {
  constructor(git, { cleanHtml, assertEditable } = {}) {
    this.git = git; this.cleanHtml = cleanHtml; this.assertEditable = assertEditable
  }
  commit(prepare, message) {
    return this.git.commit(async snapshot => {
      // A ref conflict reruns this check on the new snapshot before writing.
      await this.assertEditable?.(snapshot)
      return prepare(snapshot)
    }, message)
  }
  get testMode() { return this.git.branch === DASHBOARD_TEST_BRANCH }
  path(id) { if (!uuid.test(id)) throw fail(400, 'Ogiltigt flask-ID.'); return `bottles/${id}.json` }
  change(snapshot, path, value) { return { path, expected: snapshot.files.get(path) || null, bytes: value === null ? null : encode(value) } }
  async list(snapshot) {
    const index = await this.git.readJson(snapshot, 'catalogue.json')
    if (index?.value.schemaVersion !== 2 || !Array.isArray(index.value.items)) throw fail(503, 'Katalogens privata index behöver synkroniseras.')
    const rows = index.value.items, ids = new Set()
    for (const row of rows) {
      if (ids.has(row.id) || snapshot.files.get(this.path(row.id)) !== row.revision) throw fail(409, 'Git-innehållet har ändrats utanför CMS. Synkronisera det privata indexet.')
      ids.add(row.id)
    }
    if ([...snapshot.files.keys()].filter(path => path.startsWith('bottles/')).length !== rows.length) throw fail(409, 'Katalogens privata index är ofullständigt.')
    return rows
  }
  async save(id, { item, revision } = {}) {
    const path = this.path(id); let resultRow
    const result = await this.commit(async snapshot => {
      const rows = await this.list(snapshot), old = rows.find(row => row.id === id)
      const row = bottleValue(id, item, old), bytes = encode(row), nextRevision = await blobSha(bytes)
      resultRow = { ...row, revision: nextRevision }
      if (old?.revision === nextRevision) return [] // Safe retry after a lost response.
      if ((old?.revision || null) !== revision) throw fail(409, 'Flaskan har ändrats. Ladda om innan du sparar igen.')
      const deleted = (await this.git.readJson(snapshot, 'deleted.json'))?.value || { items: [] }
      const changes = [
        { path, expected: revision, bytes },
        this.change(snapshot, 'catalogue.json', { schemaVersion: 2, items: [...rows.filter(row => row.id !== id), resultRow].sort((a,b) => a.id.localeCompare(b.id)) }),
      ]
      if (deleted.items.some(row => row.id === id)) {
        changes.push(this.change(snapshot, 'deleted.json', { items: deleted.items.filter(row => row.id !== id) }))
      }
      return changes
    }, 'Save beta bottle ' + id)
    return { id, revision: resultRow.revision, commit: result.commit }
  }
  async remove(id, revision) {
    const path = this.path(id)
    return this.commit(async snapshot => {
      const rows = await this.list(snapshot), row = rows.find(row => row.id === id)
      if (!row) throw fail(404, 'Flaskan finns inte.')
      if (!revision || revision !== row.revision) throw fail(409, 'Flaskan har ändrats. Ladda om innan borttagning.')
      if (!this.testMode && rows.length <= 1) throw fail(409, 'Den sista flaskan får inte tas bort.')
      const deleted = (await this.git.readJson(snapshot, 'deleted.json'))?.value || { items: [] }
      return [this.change(snapshot, path, null), this.change(snapshot, 'catalogue.json', { schemaVersion: 2, items: rows.filter(row => row.id !== id) }), this.change(snapshot, 'deleted.json', { items: [...deleted.items.filter(row => row.id !== id), { id, name: row.name, category: row.category, deletedAt: new Date().toISOString(), restoreCommit: snapshot.commit }] })]
    }, 'Delete beta bottle ' + id)
  }
  async readAt(path, commit) {
    if (!/^[a-f0-9]{40}$/.test(commit)) throw fail(400, 'Ogiltig historikversion.')
    try {
      const file = await this.git.api(`/contents/${path}?ref=${commit}`)
      if (file.type !== 'file' || file.encoding !== 'base64') throw Error('Invalid historical file')
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g,'')), c => c.charCodeAt(0))))
    } catch (error) { if (error.upstreamStatus === 404) return null; throw error }
  }
  historyEntries(path) {
    return this.git.api(`/commits?sha=${this.git.branch}&path=${encodeURIComponent(path)}&per_page=20`)
  }
  async history(path) {
    const entries = await this.historyEntries(path)
    return Promise.all(entries.map(async entry => ({ commit: entry.sha, date: entry.commit.committer.date, restorable: !!await this.readAt(path, entry.sha) })))
  }
  async historyVersion(path, commit, snapshot) {
    if (!/^[a-f0-9]{40}$/.test(commit)) throw fail(400, 'Ogiltig historikversion.')
    if (!(await this.historyEntries(path)).some(entry => entry.sha === commit)) throw fail(404, 'Historikversionen finns inte för innehållet.')
    const [current, value] = await Promise.all([this.git.readJson(snapshot, path), this.readAt(path, commit)])
    if (!current || !value) throw fail(404, 'Innehållet finns inte i båda versionerna.')
    return { current: current.value, value, revision: current.revision }
  }
  async restore(id, commit, revision) {
    const path = this.path(id), snapshot = await this.git.snapshot()
    const tombstones = (await this.git.readJson(snapshot, 'deleted.json'))?.value.items || []
    if (!tombstones.some(row => row.id === id && row.restoreCommit === commit) && !(await this.historyEntries(path)).some(entry => entry.sha === commit)) throw fail(400, 'Versionen tillhör inte denna flaska.')
    const item = await this.readAt(path, commit)
    if (!item || item.id !== id) throw fail(400, 'Versionen innehåller ingen flaska att återställa.')
    return this.save(id, { item, revision })
  }
  async saveDocument(key, { value, revision } = {}) {
    const clean = await documentValue(key, value, this.cleanHtml, { allowEmpty: this.testMode }), bytes = encode(clean), nextRevision = await blobSha(bytes)
    const result = await this.commit(snapshot => {
      const path = `content/${key}.json`, actual = snapshot.files.get(path)
      if (!actual) throw fail(404, 'Innehållet finns inte.')
      if (actual === nextRevision) return []
      if (!revision || revision !== actual) throw fail(409, 'Innehållet har ändrats. Dina ändringar finns kvar; ladda om innan du försöker igen.')
      return [{ path, expected: revision, bytes }]
    }, 'Save beta content ' + key)
    return { value: clean, revision: nextRevision, commit: result.commit }
  }
  async restoreDocument(key, commit, revision) {
    const path = `content/${key}.json`
    if (!(await this.historyEntries(path)).some(entry => entry.sha === commit)) throw fail(400, 'Ogiltig historikversion.')
    return this.saveDocument(key, { value: await this.readAt(path, commit), revision })
  }
  async saveMedia(bytes, type) {
    const extension = imageExtension(bytes, type), name = hex(await crypto.subtle.digest('SHA-256', bytes)) + '.' + extension, path = 'media/' + name
    await this.commit(snapshot => snapshot.files.has(path) ? [] : [{ path, expected: null, bytes }], 'Add beta image ' + name)
    return { url: '/_cms/media/' + name }
  }
}
