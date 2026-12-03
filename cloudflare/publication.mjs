import { DASHBOARD_TEST_BRANCH } from './github-content.mjs'
import { fail, fingerprint } from './validation.mjs'
import { countPublicationChanges } from '../src/utils/cmsPublicationChanges.js'

const startGraceMs = 120000
const deploymentGraceMs = 45000
let publishedSnapshotCache = null

export class HostedPublisher {
  constructor(git, env) { this.git = git; this.env = env }

  async status(snapshot = null) {
    snapshot ||= await this.git.snapshot()
    const savedFingerprint = await fingerprint(snapshot)
    const status = await this.statusForSnapshot(snapshot, savedFingerprint)
    const pendingCount = status.pending && !status.running ? await this.countPending(snapshot, status.publishedCommit) : null
    return { ...status, pendingCount }
  }

  async countPending(snapshot, publishedCommit) {
    if (!publishedCommit) return null
    const key = this.git.fullName + ':' + publishedCommit
    try {
      if (publishedSnapshotCache?.key !== key) {
        publishedSnapshotCache = { key, snapshot: await this.git.snapshotAt(publishedCommit) }
      }
      const published = publishedSnapshotCache.snapshot
      const changedPaths = [...new Set([...published.files.keys(), ...snapshot.files.keys()])]
        .filter(path => /^(bottles|content)\//.test(path) && published.files.get(path) !== snapshot.files.get(path))
      return await countPublicationChanges(changedPaths, path => Promise.all(
        [published, snapshot].map(async version => (await this.git.readJson(version, path))?.value)
      ))
    } catch { return null }
  }

  async assertEditable(snapshot) {
    const { running } = await this.requestState(snapshot)
    if (running) throw fail(423, 'Publicering pågår. Redigeringen öppnas när den är klar.')
  }

  async requestState(snapshot) {
    const request = (await this.git.readJson(snapshot, 'publication/request.json'))?.value
    const publishedFingerprint = this.env.PUBLISHED_CONTENT_FINGERPRINT
    let running = false, lastError = null
    if (request && request.fingerprint !== publishedFingerprint) {
      // The event-filtered run list can omit recently dispatched jobs.
      const runs = await this.git.api('/actions/workflows/publish-beta.yml/runs?per_page=20')
      const run = runs.workflow_runs.find(candidate => candidate.display_title === 'Publish beta ' + request.id)
      if (!run) {
        running = Date.now() - Date.parse(request.requestedAt) < startGraceMs
        if (!running) lastError = 'Publiceringen startade inte.'
      } else if (run.status !== 'completed') {
        running = true
      } else if (run.conclusion !== 'success') {
        lastError = 'Publiceringen misslyckades.'
      } else {
        // The workflow can finish before the new Worker is visible here.
        running = Date.now() - Date.parse(run.updated_at || request.requestedAt) < deploymentGraceMs
        if (!running) lastError = 'Publiceringen kunde inte bekräftas.'
      }
    }

    return { request, running, lastError }
  }

  async statusForSnapshot(snapshot, savedFingerprint) {
    const { request, running, lastError } = await this.requestState(snapshot)
    return {
      savedCommit: snapshot.commit,
      publishedCommit: this.env.PUBLISHED_CONTENT_COMMIT || null,
      requestedCommit: request?.contentCommit || null,
      pending: savedFingerprint !== this.env.PUBLISHED_CONTENT_FINGERPRINT,
      changesAfterRequest: !!request && savedFingerprint !== request.fingerprint,
      running, lastError,
    }
  }

  async publish() {
    if (this.git.branch !== DASHBOARD_TEST_BRANCH) throw fail(409, 'Publicering är tillgänglig i testmiljön.')
    let request, current
    await this.git.commit(async snapshot => {
      const savedFingerprint = await fingerprint(snapshot)
      current = await this.statusForSnapshot(snapshot, savedFingerprint)
      request = null
      // Re-evaluated after a Git ref conflict, so only one caller dispatches.
      if (current.running || !current.pending) return []
      request = { id: crypto.randomUUID(), contentCommit: snapshot.commit, fingerprint: savedFingerprint, requestedAt: new Date().toISOString() }
      return [{ path: 'publication/request.json', expected: snapshot.files.get('publication/request.json') || null, bytes: new TextEncoder().encode(JSON.stringify(request, null, 2) + '\n') }]
    }, 'Request beta publication')
    if (!request) return current
    await this.git.api('/actions/workflows/publish-beta.yml/dispatches', { method: 'POST', body: { ref: this.git.branch, inputs: { request_id: request.id, content_commit: request.contentCommit, content_fingerprint: request.fingerprint } } })
    return { ...current, requestedCommit: request.contentCommit, changesAfterRequest: false, running: true, lastError: null }
  }
}
