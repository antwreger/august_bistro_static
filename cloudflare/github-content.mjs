// Server-side only. No filesystem, subprocesses or third-party dependencies.
const shaPattern = /^[a-f0-9]{40}$/
const bottle = '[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}'
const permittedPath = new RegExp(`^(?:bottles/${bottle}\\.json|content/(?:menu|hours|contact|news|tastings)\\.json|media/[a-f0-9]{64}\\.(?:png|jpg|webp)|catalogue\\.json|deleted\\.json|publication/(?:request|status|baseline)\\.json)$`)
const fail = (status, message) => Object.assign(new Error(message), { status })
const checkedSha = value => {
  if (!shaPattern.test(value || '')) throw fail(503, 'Ogiltigt svar från innehållslagringen.')
  return value
}
const checkedPath = path => {
  if (typeof path !== 'string' || !permittedPath.test(path)) throw fail(400, 'Otillåten innehållsfil.')
  return path
}

export const DASHBOARD_TEST_BRANCH = 'dashboard-test'
export function assertContentBranch(branch = 'main') {
  if (branch !== 'main' && branch !== DASHBOARD_TEST_BRANCH) throw Error('Unsupported beta content branch.')
  return branch
}

export class GithubContent {
  constructor({ owner, repository, token, branch, fetch: fetcher = (...args) => globalThis.fetch(...args) }) {
    if (!/^[a-zA-Z0-9-]+$/.test(owner || '') || !/^[a-zA-Z0-9_.-]+$/.test(repository || '') || !token) throw fail(503, 'Privat innehållslagring är inte konfigurerad.')
    if (['august_bistro_static', 'august-2.0'].includes(repository.toLowerCase())) throw fail(503, 'Kod- och originalrepo får inte användas som innehållslagring.')
    this.base = `https://api.github.com/repos/${owner}/${repository}`
    this.fullName = `${owner}/${repository}`.toLowerCase()
    this.branch = assertContentBranch(branch)
    this.token = token
    this.fetcher = fetcher
  }
  async api(path = '', { method = 'GET', body } = {}) {
    let response
    try {
      response = await this.fetcher(this.base + path, {
        method, redirect: 'manual', signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'August-Bistro-Beta-CMS', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      })
    } catch { throw fail(503, 'Innehållslagringen kunde inte nås. Försök igen.') }
    if (!response.ok) {
      // Never forward upstream bodies, request headers or credentials to clients.
      const error = fail(503, 'Innehållslagringen kunde inte utföra åtgärden. Försök igen.')
      error.upstreamStatus = response.status
      throw error
    }
    if (response.status === 204) return null
    try { return await response.json() } catch { throw fail(503, 'Innehållslagringen gav ett ogiltigt svar.') }
  }
  async snapshot() {
    // Check on every transaction: changing repository visibility must stop writes.
    const repository = await this.api()
    if (repository.private !== true || repository.archived || repository.disabled || repository.full_name?.toLowerCase() !== this.fullName) throw fail(503, 'Innehållsrepot måste vara privat och aktivt.')
    const ref = await this.api('/git/ref/heads/' + this.branch)
    return this.snapshotAt(ref.object?.sha)
  }
  async snapshotAt(ref) {
    const commit = checkedSha(ref)
    const current = await this.api('/git/commits/' + commit)
    const tree = checkedSha(current.tree?.sha)
    const entries = await this.api(`/git/trees/${tree}?recursive=1`)
    if (entries.truncated || !Array.isArray(entries.tree)) throw fail(503, 'Innehållsträdet är för stort för säker redigering.')
    const files = new Map()
    for (const entry of entries.tree) if (permittedPath.test(entry.path)) {
      if (entry.type !== 'blob' || entry.mode !== '100644') throw fail(503, 'Innehållsfiler får inte vara länkar eller körbara filer.')
      files.set(entry.path, checkedSha(entry.sha))
    }
    return { commit, tree, files }
  }
  async read(snapshot, path) {
    checkedPath(path)
    const sha = snapshot.files.get(path)
    if (!sha) return null
    const blob = await this.api('/git/blobs/' + checkedSha(sha))
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string' || blob.content.length > 1500000) throw fail(503, 'Innehållsfilen är ogiltig eller för stor.')
    let bytes
    try { bytes = Uint8Array.from(atob(blob.content.replace(/\s/g, '')), char => char.charCodeAt(0)) }
    catch { throw fail(503, 'Innehållsfilen kunde inte avkodas.') }
    return { bytes, revision: sha }
  }
  async readJson(snapshot, path) {
    const entry = await this.read(snapshot, path)
    if (!entry) return null
    try { return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(entry.bytes)), revision: entry.revision } }
    catch { throw fail(503, 'Innehållsfilen innehåller ogiltig JSON.') }
  }
  async commit(prepare, message) {
    if (typeof prepare !== 'function' || typeof message !== 'string' || !message.trim() || message.length > 160 || /[\r\n]/.test(message)) throw fail(400, 'Ogiltig sparoperation.')
    // prepare must be side-effect free: it may run again on a newer Git head.
    // It must compare the user's original revision, not overwrite it on retries.
    for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = await this.snapshot()
      const changes = await prepare(snapshot)
      if (!Array.isArray(changes) || changes.length > 8) throw fail(400, 'För många filer i en sparoperation.')
      if (!changes.length) return { commit: snapshot.commit, unchanged: true }
      const paths = new Set(), tree = []
      for (const change of changes) {
        const path = checkedPath(change.path)
        if (paths.has(path)) throw fail(400, 'Dubblerad innehållsfil.')
        paths.add(path)
        if (change.expected !== null && !shaPattern.test(change.expected || '')) throw fail(400, 'Innehållets version saknas.')
        const actual = snapshot.files.get(path) || null
        if (actual !== change.expected) throw fail(409, 'Innehållet har ändrats. Ladda om innan du sparar igen.')
        if (change.bytes === null) {
          if (actual) tree.push({ path, mode: '100644', type: 'blob', sha: null })
          continue
        }
        if (!(change.bytes instanceof Uint8Array) || change.bytes.byteLength > 1024 * 1024) throw fail(413, 'Innehållsfilen är för stor.')
        let binary = ''
        for (let offset = 0; offset < change.bytes.length; offset += 8192) binary += String.fromCharCode(...change.bytes.subarray(offset, offset + 8192))
        const blob = await this.api('/git/blobs', { method: 'POST', body: { content: btoa(binary), encoding: 'base64' } })
        const sha = checkedSha(blob.sha)
        if (sha !== actual) tree.push({ path, mode: '100644', type: 'blob', sha })
      }
      if (!tree.length) return { commit: snapshot.commit, unchanged: true }
      // base_tree is mandatory: untouched files are preserved, never recreated.
      const nextTree = await this.api('/git/trees', { method: 'POST', body: { base_tree: snapshot.tree, tree } })
      const next = await this.api('/git/commits', { method: 'POST', body: { message, tree: checkedSha(nextTree.sha), parents: [snapshot.commit] } })
      const commit = checkedSha(next.sha)
      try {
        await this.api('/git/refs/heads/' + this.branch, { method: 'PATCH', body: { sha: commit, force: false } })
        return { commit, unchanged: false }
      } catch (error) {
        if (![409, 422].includes(error.upstreamStatus)) throw error
        // A concurrent commit won. Re-read and preserve unrelated edits, or
        // reject with 409 when the user's particular file has changed.
      }
    }
    throw fail(409, 'Flera samtidiga ändringar. Försök igen med den senaste versionen.')
  }
}
