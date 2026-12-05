import { DASHBOARD_TEST_BRANCH } from './github-content.mjs'
import { documentKeys, encode, fail, fingerprint, uuid } from './validation.mjs'
import { releaseIsBlocking, releasePath, releaseProtocol, requestPath, retirePreparedRelease } from './publication-release.mjs'
import { countPublicationChanges } from '../src/utils/cmsPublicationChanges.js'

const startGraceMs = 120000
const deploymentGraceMs = 45000
const dispatchRejected = 'Publiceringsjobbet avvisades. Försök igen.'
const uncertainStart = 'Jobbstarten kunde inte bekräftas. Kontrollerar om publiceringen startade.'
const definiteRejections = new Set([400, 401, 403, 404, 422])
const isRunId = id => Number.isSafeInteger(id) && id > 0

export class HostedPublisher {
  constructor(git, env) { this.git = git; this.env = env }
  get fenced() { return this.env.CMS_PUBLICATION_PROTOCOL === releaseProtocol }

  async retireUnclaimed(id) {
    if (!this.fenced || this.git.branch !== DASHBOARD_TEST_BRANCH || !uuid.test(id || '')) throw fail(409, 'Begäran kan inte återtas.')
    await this.git.commit(async snapshot => {
      const current = await this.git.readJson(snapshot, requestPath)
      if (current?.value.protocol !== releaseProtocol || current.value.id !== id) throw fail(409, 'Publiceringsbegäran har ändrats.')
      if (current.value.retiredAt) return []
      const lease = (await this.git.readJson(snapshot, releasePath))?.value
      if (lease?.requestId === id || this.env.PUBLISHED_REQUEST_ID === id) {
        throw fail(409, 'Driftsättningen har redan fått ensamrätt. Verifiera den aktiva Worker-versionen.')
      }
      return [{ path: requestPath, expected: current.revision, bytes: encode({ ...current.value, retiredAt: new Date().toISOString() }) }]
    }, 'Retire unclaimed beta publication ' + id)
    return { retired: true, requestId: id }
  }

  async retirePrepared(id) {
    if (!this.fenced || this.git.branch !== DASHBOARD_TEST_BRANCH) throw fail(409, 'Driftsättningen kan inte återtas.')
    await retirePreparedRelease(this.git, id)
    return { retired: true, releaseId: id }
  }

  async summary(snapshot) {
    const savedFingerprint = await fingerprint(snapshot)
    const status = await this.statusForSnapshot(snapshot, savedFingerprint)
    return {
      ...status,
      revisions: Object.fromEntries([
        ['bottles', snapshot.files.get('catalogue.json') || null],
        ...documentKeys.map(key => [key, snapshot.files.get(`content/${key}.json`) || null]),
      ]),
    }
  }

  async status(snapshot = null) {
    snapshot ||= await this.git.readSnapshot()
    const status = await this.summary(snapshot)
    const pendingCount = status.pending && !status.running ? await this.countPending(snapshot, status.publishedCommit) : null
    return { ...status, pendingCount }
  }

  async changes(savedCommit, publishedCommit) {
    const snapshot = await this.git.readSnapshot()
    if (!publishedCommit || publishedCommit !== this.env.PUBLISHED_CONTENT_COMMIT || savedCommit !== snapshot.commit) {
      throw fail(409, 'Innehållets version har ändrats. Hämta aktuell status.')
    }
    return { savedCommit, publishedCommit, pendingCount: await this.countPending(snapshot, publishedCommit) }
  }

  async countPending(snapshot, publishedCommit) {
    if (!publishedCommit) return null
    const key = publishedCommit + ':' + snapshot.commit
    const cached = this.git.completedCount(key)
    if (cached !== undefined) return cached
    try {
      const published = await this.git.readSnapshotAt(publishedCommit)
      const changedPaths = [...new Set([...published.files.keys(), ...snapshot.files.keys()])]
        .filter(path => /^(bottles|content)\//.test(path) && published.files.get(path) !== snapshot.files.get(path))
      const count = await countPublicationChanges(changedPaths, path => Promise.all(
        [published, snapshot].map(async version => (await this.git.readJson(version, path))?.value)
      ))
      this.git.rememberCount(key, count)
      return count
    } catch { return null }
  }

  async assertEditable(snapshot) {
    // Older builds retain their original protection through rollout and rollback.
    if (this.fenced) {
      const request = (await this.git.readJson(snapshot, requestPath))?.value
      if (!request || request.protocol === releaseProtocol) return
    }
    const { running } = await this.requestState(snapshot)
    if (running) throw fail(423, 'Publicering pågår. Redigeringen öppnas när den är klar.')
  }

  async requestState(snapshot) {
    const [record, releaseRecord] = await Promise.all([
      this.git.readJson(snapshot, requestPath),
      this.git.readJson(snapshot, releasePath),
    ])
    const request = record?.value, lease = releaseRecord?.value
    const releaseBlocked = releaseIsBlocking(lease, this.env)
    const pinned = request?.protocol === releaseProtocol
    const served = pinned
      ? request.id === this.env.PUBLISHED_REQUEST_ID && request.contentCommit === this.env.PUBLISHED_CONTENT_COMMIT &&
        request.fingerprint === this.env.PUBLISHED_CONTENT_FINGERPRINT
      : request?.fingerprint === this.env.PUBLISHED_CONTENT_FINGERPRINT
    if (releaseBlocked && lease.kind === 'content' && request?.id === lease.requestId) {
      return { request, lease, running: true, verifying: true, releaseBlocked, lastError: null }
    }
    let running = false, verifying = false, lastError = null
    if (request && !served && !request.retiredAt) {
      if (request.deploymentRejectedAt) {
        return { request, lease, running, verifying, releaseBlocked, lastError: 'Cloudflare avvisade driftsättningen.' }
      }
      if (definiteRejections.has(request.rejectionStatus)) {
        return { request, lease, running, verifying, releaseBlocked, lastError: dispatchRejected }
      }
      const run = await this.findRun(request)
      if (!run) {
        running = verifying = true
        if (Date.now() - Date.parse(request.requestedAt) >= startGraceMs) lastError = uncertainStart
      } else if (run.status !== 'completed' || !run.conclusion) {
        running = true
        verifying = run.status === 'completed'
      } else if (run.conclusion !== 'success') {
        lastError = 'Publiceringen misslyckades.'
      } else {
        // Actions finishing is not confirmation from the serving Worker.
        running = verifying = true
        if (Date.now() - Date.parse(run.updated_at || request.requestedAt) >= deploymentGraceMs) {
          lastError = 'Publiceringen kunde inte bekräftas.'
        }
      }
    }

    return { request, lease, running, verifying, releaseBlocked, lastError }
  }

  async findRun(request) {
    const title = 'Publish beta ' + request.id
    if (isRunId(request.runId)) {
      try {
        const run = await this.git.api('/actions/runs/' + request.runId)
        if (run?.id !== request.runId || run.display_title !== title) throw fail(503, 'Publiceringsjobbet kunde inte verifieras.')
        return run
      } catch (error) {
        if (error.upstreamStatus === 404) return null
        throw error
      }
    }
    // A dispatch response can be lost. Finding its title proves it exists.
    // Absence from the list says nothing about acceptance.
    const runs = await this.git.api('/actions/workflows/publish-beta.yml/runs?per_page=100')
    return runs.workflow_runs.find(candidate => candidate.display_title === title)
  }

  async recordDispatch(request, details, message) {
    await this.git.commit(async snapshot => {
      const current = await this.git.readJson(snapshot, requestPath)
      if (current?.value.id !== request.id) return []
      const bytes = new TextEncoder().encode(JSON.stringify({ ...current.value, ...details }, null, 2) + '\n')
      return [{ path: requestPath, expected: current.revision, bytes }]
    }, message)
  }

  async statusForSnapshot(snapshot, savedFingerprint) {
    const { request, lease, running, verifying, releaseBlocked, lastError } = await this.requestState(snapshot)
    return {
      savedCommit: snapshot.commit,
      publishedCommit: this.env.PUBLISHED_CONTENT_COMMIT || null,
      requestedCommit: request?.contentCommit || null,
      pending: savedFingerprint !== this.env.PUBLISHED_CONTENT_FINGERPRINT,
      changesAfterRequest: !!request && savedFingerprint !== request.fingerprint,
      running, verifying, lastError,
      ...(this.fenced ? { releaseBlocked, releaseId: lease?.id || null, requestedId: request?.id || null, concurrentWrites: !request || request.protocol === releaseProtocol || !running } : {}),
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
      if (current.running || current.releaseBlocked || !current.pending) return []
      if (!this.fenced && snapshot.files.has(releasePath)) throw fail(423, 'Publicering kräver den aktuella Worker-versionen.')
      request = { id: crypto.randomUUID(), contentCommit: snapshot.commit, fingerprint: savedFingerprint, requestedAt: new Date().toISOString(),
        ...(this.fenced ? { protocol: releaseProtocol } : {}) }
      return [{ path: requestPath, expected: snapshot.files.get(requestPath) || null, bytes: new TextEncoder().encode(JSON.stringify(request, null, 2) + '\n') }]
    }, 'Request beta publication')
    if (!request) return current
    let runId
    try {
      const result = await this.git.api('/actions/workflows/publish-beta.yml/dispatches', {
        method: 'POST',
        body: { ref: this.git.branch, inputs: { request_id: request.id, content_commit: request.contentCommit, content_fingerprint: request.fingerprint }, return_run_details: true },
      })
      if (isRunId(result?.workflow_run_id)) runId = result.workflow_run_id
    } catch (error) {
      // Neither a timeout nor a server error proves that GitHub rejected the job.
      const rejectionStatus = error.upstreamStatus
      if (!definiteRejections.has(rejectionStatus)) throw fail(503, uncertainStart)
      await this.recordDispatch(request, { dispatchRejected: true, rejectionStatus }, 'Record rejected beta publication dispatch')
      throw fail(503, dispatchRejected)
    }
    if (runId) {
      try {
        await this.recordDispatch(request, { runId }, 'Record beta publication run')
      } catch {
        // The reservation is already durable. Reconcile this job by title instead.
        runId = undefined
      }
    }
    return { ...current, ...(this.fenced ? { requestedId: request.id } : {}), requestedCommit: request.contentCommit, changesAfterRequest: false, running: true, verifying: !runId, lastError: null }
  }
}
