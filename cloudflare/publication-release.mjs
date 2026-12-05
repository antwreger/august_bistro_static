import { encode, fail, uuid } from './validation.mjs'

export const releaseProtocol = 'pinned-v1'
export const requestPath = 'publication/request.json'
export const releasePath = 'publication/release.json'
export const validReleaseId = id => typeof id === 'string' && /^[1-9]\d{0,19}-[1-9]\d{0,9}$/.test(id)
export const validContent = (commit, fingerprint) => /^[a-f0-9]{40}$/.test(commit || '') && /^[a-f0-9]{64}$/.test(fingerprint || '')

export function releaseIsServing(release, bindings) {
  return !!release && release.id === bindings.PUBLISHED_RELEASE_ID &&
    release.commit === bindings.PUBLISHED_CONTENT_COMMIT &&
    release.fingerprint === bindings.PUBLISHED_CONTENT_FINGERPRINT &&
    (release.requestId || '') === (bindings.PUBLISHED_REQUEST_ID || '')
}

export function verifyReleaseRequest(request, { requestId, commit, fingerprint }) {
  if (request?.protocol !== releaseProtocol || request.retiredAt || !uuid.test(requestId || '') ||
      request.id !== requestId || request.contentCommit !== commit || request.fingerprint !== fingerprint ||
      request.dispatchRejected) throw fail(409, 'Publiceringsbegäran är avbruten, avvisad eller ersatt.')
}

export async function claimRelease(git, { id, commit, fingerprint, requestId, live, codeOnly }) {
  if (!validReleaseId(id) || !validContent(commit, fingerprint)) throw fail(400, 'Ogiltig driftsättningsrevision.')
  await git.commit(async snapshot => {
    const [lease, request] = await Promise.all([
      git.readJson(snapshot, releasePath),
      git.readJson(snapshot, requestPath),
    ])
    if (lease && (lease.value.id === id || !releaseIsServing(lease.value, live))) {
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
    const value = { id, kind: codeOnly ? 'code' : 'content', commit, fingerprint, requestId: requestId || null }
    return [{ path: releasePath, expected: lease?.revision || null, bytes: encode(value) }]
  }, 'Reserve beta deployment ' + id)
}
