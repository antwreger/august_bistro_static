import { fingerprint } from './validation.mjs'
export class HostedPublisher {
  constructor(git, env) { this.git = git; this.env = env }
  async status(snapshot = null) {
    snapshot ||= await this.git.snapshot()
    const savedFingerprint = await fingerprint(snapshot), pending = savedFingerprint !== this.env.PUBLISHED_CONTENT_FINGERPRINT
    const request = (await this.git.readJson(snapshot, 'publication/request.json'))?.value
    let running = false, lastError = null
    if (pending && request) {
      // Match the request title directly: GitHub's event-filtered list can omit
      // recent dispatches even when their individual run is already complete.
      const runs = await this.git.api('/actions/workflows/publish-beta.yml/runs?per_page=20')
      const run = runs.workflow_runs.find(run => run.display_title === 'Publish beta ' + request.id)
      running = run ? run.status !== 'completed' : Date.now() - Date.parse(request.requestedAt) < 120000
      if (run?.status === 'completed' && run.conclusion !== 'success') lastError = 'Publiceringen misslyckades. Den tidigare publicerade sidan behålls.'
      if (!run && !running) lastError = 'Byggningen startade inte. Försök publicera igen.'
    }
    return { savedCommit: snapshot.commit, publishedCommit: this.env.PUBLISHED_CONTENT_COMMIT || null, pending, running, lastError }
  }
  async publish() {
    let request
    await this.git.commit(async snapshot => {
      request = { id: crypto.randomUUID(), contentCommit: snapshot.commit, fingerprint: await fingerprint(snapshot), requestedAt: new Date().toISOString() }
      return [{ path: 'publication/request.json', expected: snapshot.files.get('publication/request.json') || null, bytes: new TextEncoder().encode(JSON.stringify(request, null, 2) + '\n') }]
    }, 'Request beta publication')
    await this.git.api('/actions/workflows/publish-beta.yml/dispatches', { method: 'POST', body: { ref: this.git.branch, inputs: { request_id: request.id, content_commit: request.contentCommit, content_fingerprint: request.fingerprint } } })
    return { savedCommit: request.contentCommit, publishedCommit: this.env.PUBLISHED_CONTENT_COMMIT || null, pending: true, running: true, lastError: null }
  }
}
