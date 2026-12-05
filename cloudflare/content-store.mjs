import { DASHBOARD_TEST_BRANCH } from './github-content.mjs'
import { fail, uuid, encode, blobSha, bottleValue, documentValue, imageExtension, hex } from './validation.mjs'

export class HostedStore {
  constructor(git, { cleanHtml, assertEditable } = {}) {
    this.git = git; this.cleanHtml = cleanHtml; this.assertEditable = assertEditable
  }
  async operation(snapshot, { id, owner }) {
    const record = (await this.git.readJson(snapshot, `operations/${id}.json`))?.value
    if (!record) return { state: 'unknown' }
    if (record.owner !== owner) throw fail(404, 'Åtgärden finns inte.')
    return record
  }
  async operationStatus(operation, cancel = false) {
    let record
    if (cancel) {
      await this.git.commit(async snapshot => {
        record = await this.operation(snapshot, operation)
        if (record.state !== 'unknown') return []
        await this.assertEditable?.(snapshot)
        record = { state: 'cancelled', owner: operation.owner }
        return [this.change(snapshot, `operations/${operation.id}.json`, record)]
      }, 'Cancel unconfirmed CMS operation ' + operation.id)
    } else record = await this.operation(await this.git.snapshot(), operation)
    const { state, result, error, status } = record
    return { state, result, error, status }
  }
  async mutate(prepare, message, operation) {
    let record
    const gitResult = await this.git.commit(async snapshot => {
      if (operation) {
        record = await this.operation(snapshot, operation)
        if (record.state === 'cancelled') throw fail(409, 'Åtgärden avbröts.')
        if (record.state !== 'unknown') {
          if (record.binding !== operation.binding) throw fail(409, 'Åtgärds-ID används redan för en annan ändring.')
          return []
        }
      }
      // A ref conflict reruns this check on the new snapshot before writing.
      await this.assertEditable?.(snapshot)
      let changes
      try {
        const { changes: prepared, value } = await prepare(snapshot)
        changes = prepared
        record = { state: 'confirmed', result: value }
      } catch (error) {
        if (!operation || ![400, 404, 409, 413, 415].includes(error.status)) throw error
        changes = []
        record = { state: 'rejected', status: error.status, error: error.message }
      }
      if (!operation) return changes
      // The receipt and content share one expectedHeadOid transaction.
      return [...changes, this.change(snapshot, `operations/${operation.id}.json`, { ...record, owner: operation.owner, binding: operation.binding })]
    }, message)
    if (record.state === 'rejected') throw Object.assign(fail(record.status, record.error), { operationState: 'rejected' })
    // A replay can run on a later head. Only unkeyed callers receive Git transaction metadata.
    return operation ? record.result : { ...gitResult, ...record.result }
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
  save(id, input, operation, restoreVersion) {
    const path = this.path(id)
    return this.mutate(async snapshot => {
      const { item, revision, commit } = restoreVersion ? await restoreVersion() : input || {}
      const rows = await this.list(snapshot), old = rows.find(row => row.id === id)
      const row = bottleValue(id, item, old)
      const restoreCommit = restoreVersion && revision === null ? commit : null
      const unchanged = old?.revision === await blobSha(encode(row))
      if (restoreCommit && old && (old.restoredFrom !== restoreCommit || !unchanged)) {
        throw fail(409, 'Flaskan har redan återställts eller ändrats.')
      }
      if (unchanged && (!operation || old.revision === revision || restoreCommit)) {
        return { changes: [], value: { id, revision: old.revision } }
      }
      if ((old?.revision || null) !== revision) throw fail(409, 'Flaskan har ändrats. Ladda om innan du sparar igen.')
      const deleted = (await this.git.readJson(snapshot, 'deleted.json'))?.value || { items: [] }
      const deletedBottle = deleted.items.find(entry => entry.id === id)
      if (restoreCommit) {
        // Check the deletion record on every Git retry, alongside the restored file.
        if (deletedBottle?.restoreCommit !== restoreCommit) throw fail(409, 'Borttagningen har ändrats. Hämta listan igen innan du återställer.')
        row.restoredFrom = restoreCommit
      } else if (deletedBottle) {
        throw fail(409, 'Flaskan har tagits bort. Återställ den från listan över borttagna flaskor.')
      }
      row.mutationGeneration = crypto.randomUUID()
      const bytes = encode(row), nextRevision = await blobSha(bytes)
      const resultRow = { ...row, revision: nextRevision }
      const changes = [
        { path, expected: revision, bytes },
        this.change(snapshot, 'catalogue.json', { schemaVersion: 2, items: [...rows.filter(row => row.id !== id), resultRow].sort((a,b) => a.id.localeCompare(b.id)) }),
      ]
      if (deletedBottle) changes.push(this.change(snapshot, 'deleted.json', { items: deleted.items.filter(row => row.id !== id) }))
      return { changes, value: { id, revision: nextRevision } }
    }, 'Save beta bottle ' + id, operation)
  }
  remove(id, revision, operation) {
    const path = this.path(id)
    let sawExisting = false
    return this.mutate(async snapshot => {
      const rows = await this.list(snapshot), row = rows.find(row => row.id === id)
      if (!row) {
        const deleted = (await this.git.readJson(snapshot, 'deleted.json'))?.value
        if (!sawExisting && revision && deleted?.items.some(entry => entry.id === id && entry.revision === revision)) return { changes: [], value: { id } }
        throw fail(404, 'Flaskan finns inte.')
      }
      sawExisting = true
      if (!revision || revision !== row.revision) throw fail(409, 'Flaskan har ändrats. Ladda om innan borttagning.')
      if (!this.testMode && rows.length <= 1) throw fail(409, 'Den sista flaskan får inte tas bort.')
      const deleted = (await this.git.readJson(snapshot, 'deleted.json'))?.value || { items: [] }
      return { value: { id }, changes: [
        this.change(snapshot, path, null),
        this.change(snapshot, 'catalogue.json', { schemaVersion: 2, items: rows.filter(row => row.id !== id) }),
        this.change(snapshot, 'deleted.json', { items: [...deleted.items.filter(row => row.id !== id), { id, name: row.name, category: row.category, revision: row.revision, deletedAt: new Date().toISOString(), restoreCommit: snapshot.commit }] }),
      ] }
    }, 'Delete beta bottle ' + id, operation)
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
  restore(id, commit, revision, operation) {
    const path = this.path(id)
    return this.save(id, null, operation, async () => {
      if (revision !== null && !(await this.historyEntries(path)).some(entry => entry.sha === commit)) {
        throw fail(400, 'Versionen tillhör inte denna flaska.')
      }
      const item = await this.readAt(path, commit)
      if (!item || item.id !== id) throw fail(400, 'Versionen innehåller ingen flaska att återställa.')
      return { item, revision, commit }
    })
  }
  saveDocument(key, input, operation, restoreVersion) {
    const path = `content/${key}.json`
    return this.mutate(async snapshot => {
      const { value, revision } = restoreVersion ? await restoreVersion() : input || {}
      const clean = await documentValue(key, value, this.cleanHtml, { allowEmpty: this.testMode })
      const old = await this.git.readJson(snapshot, path)
      if (!old) throw fail(404, 'Innehållet finns inte.')
      const unchanged = JSON.stringify(old.value) === JSON.stringify(clean)
      if (unchanged && (!operation || revision === old.revision)) return { changes: [], value: { value: clean, revision: old.revision } }
      if (!revision || revision !== old.revision) throw fail(409, 'Innehållet har ändrats. Dina ändringar finns kvar; ladda om innan du försöker igen.')
      // JSON whitespace carries the mutation generation without changing the existing document schema.
      const marker = [...crypto.getRandomValues(new Uint8Array(16))]
        .map(byte => byte.toString(2).padStart(8, '0')).join('').replace(/0/g, ' ').replace(/1/g, '\t')
      const bytes = new TextEncoder().encode(JSON.stringify(clean, null, 2) + '\n' + marker + '\n')
      const nextRevision = await blobSha(bytes)
      return { changes: [{ path, expected: revision, bytes }], value: { value: clean, revision: nextRevision } }
    }, 'Save beta content ' + key, operation)
  }
  restoreDocument(key, commit, revision, operation) {
    const path = `content/${key}.json`
    return this.saveDocument(key, null, operation, async () => {
      if (!(await this.historyEntries(path)).some(entry => entry.sha === commit)) throw fail(400, 'Ogiltig historikversion.')
      return { value: await this.readAt(path, commit), revision }
    })
  }
  async saveMedia(bytes, type, operation) {
    return this.mutate(async snapshot => {
      const extension = imageExtension(bytes, type), name = hex(await crypto.subtle.digest('SHA-256', bytes)) + '.' + extension, path = 'media/' + name
      return { changes: snapshot.files.has(path) ? [] : [{ path, expected: null, bytes }], value: { url: '/_cms/media/' + name } }
    }, 'Add beta image', operation)
  }
}
