import { encode, fail, uuid } from './validation.mjs'

export const releaseProtocol = 'pinned-v1'
export const requestPath = 'publication/request.json'
export const releasePath = 'publication/release.json'
export const validReleaseId = id => typeof id === 'string' && /^[1-9]\d{0,19}-[1-9]\d{0,9}$/.test(id)
export const validContent = (commit, fingerprint) => /^[a-f0-9]{40}$/.test(commit || '') && /^[a-f0-9]{64}$/.test(fingerprint || '')

export function releaseIsServing(release, bindings) {
  return !!release && release.id === bindings.PUBLISHED_RELEASE_ID &&
    (!release.versionId || release.versionId === bindings.CF_VERSION_METADATA?.id) &&
    release.commit === bindings.PUBLISHED_CONTENT_COMMIT &&
    release.fingerprint === bindings.PUBLISHED_CONTENT_FINGERPRINT &&
    (release.requestId || '') === (bindings.PUBLISHED_REQUEST_ID || '')
}

export function verifyReleaseRequest(request, { requestId, commit, fingerprint }) {
  if (request?.protocol !== releaseProtocol || request.retiredAt || !uuid.test(requestId || '') ||
      request.id !== requestId || request.contentCommit !== commit || request.fingerprint !== fingerprint ||
      request.dispatchRejected || request.deploymentRejectedAt) throw fail(409, 'Publiceringsbegäran är avbruten, avvisad eller ersatt.')
}

export function activationRejected(status) {
  return status === 401 || status === 403
}

export function releaseIsBlocking(release, bindings) {
  if (!release || releaseIsServing(release, bindings)) return false
  if (!uuid.test(release.versionId || '')) return true
  return !(release.activationStartedAt ? activationRejected(release.activationRejectionStatus) : release.retiredAt)
}

export async function claimRelease(git, { id, commit, fingerprint, requestId, live, codeOnly, versionId }) {
  if (!validReleaseId(id) || !validContent(commit, fingerprint) || (versionId !== undefined && !uuid.test(versionId))) throw fail(400, 'Ogiltig driftsättningsrevision.')
  await git.commit(async snapshot => {
    const [lease, request] = await Promise.all([
      git.readJson(snapshot, releasePath),
      git.readJson(snapshot, requestPath),
    ])
    if (lease && (lease.value.id === id || releaseIsBlocking(lease.value, live))) {
      throw fail(409, 'En tidigare driftsättning har redan fått ensamrätt och måste verifieras.')
    }
    if (codeOnly) {
      if (live.PUBLISHED_CONTENT_COMMIT !== commit || live.PUBLISHED_CONTENT_FINGERPRINT !== fingerprint ||
          (live.PUBLISHED_REQUEST_ID || '') !== (requestId || '')) {
        throw fail(409, 'Publicerat innehåll har ändrats under kodbygget.')
      }
    } else {
      verifyReleaseRequest(request?.value, { requestId, commit, fingerprint })
      if (live.PUBLISHED_REQUEST_ID === requestId) throw fail(409, 'Begäran är redan driftsatt.')
    }
    const value = { id, kind: codeOnly ? 'code' : 'content', commit, fingerprint, requestId: requestId || null, ...(versionId && { versionId }) }
    return [{ path: releasePath, expected: lease?.revision || null, bytes: encode(value) }]
  }, 'Reserve beta deployment ' + id)
}

export function beginReleaseActivation(git, id, versionId) {
  return changePreparedRelease(git, id, 'Start beta deployment ', ({ release, request }) => {
    if (release.versionId !== versionId || release.activationStartedAt || release.retiredAt) {
      throw fail(409, 'Driftsättningen kan inte aktiveras igen.')
    }
    if (release.kind === 'content') verifyReleaseRequest(request?.value, release)
    return { release: { ...release, activationStartedAt: new Date().toISOString() } }
  })
}

export function retirePreparedRelease(git, id) {
  return changePreparedRelease(git, id, 'Retire prepared beta deployment ', ({ release, request }) => {
    if (release.activationStartedAt) throw fail(409, 'Aktiveringen har redan påbörjats. Verifiera den aktiva Worker-versionen.')
    if (release.retiredAt) return null
    const retiredAt = new Date().toISOString()
    return {
      release: { ...release, retiredAt },
      request: release.kind === 'content' && request?.value.id === release.requestId ? { ...request.value, retiredAt } : null,
    }
  })
}

// Called only after the single activation POST returns a verified authorization refusal.
export function recordActivationRejection(git, id, versionId, status) {
  return changePreparedRelease(git, id, 'Record rejected beta activation ', ({ release, request }) => {
    if (release.versionId !== versionId || !release.activationStartedAt || !activationRejected(status)) {
      throw fail(409, 'Avvisningen matchar inte driftsättningen.')
    }
    const deploymentRejectedAt = new Date().toISOString()
    return {
      release: { ...release, activationRejectionStatus: status },
      request: release.kind === 'content' && request?.value.id === release.requestId ? { ...request.value, deploymentRejectedAt } : null,
    }
  })
}

function changePreparedRelease(git, id, message, prepare) {
  if (!validReleaseId(id)) throw fail(400, 'Ogiltigt driftsättnings-ID.')
  return git.commit(async snapshot => {
    const [lease, request] = await Promise.all([
      git.readJson(snapshot, releasePath),
      git.readJson(snapshot, requestPath),
    ])
    if (lease?.value.id !== id || !uuid.test(lease.value.versionId || '')) {
      throw fail(409, 'Driftsättningen har ändrats eller saknar förberedd version.')
    }
    const result = prepare({ release: lease.value, request })
    if (!result) return []
    const changes = [{ path: releasePath, expected: lease.revision, bytes: encode(result.release) }]
    if (result.request) changes.push({ path: requestPath, expected: request.revision, bytes: encode(result.request) })
    return changes
  }, message + id)
}
