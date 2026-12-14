import { finishCmsOperation, markCmsOperationUnknown, operationScope, selectCmsOperationsOwner, startCmsOperation } from './cmsOperations.js'

let csrfToken = ''
let confirmLoss
export function registerLossConfirmation(confirm) {
  confirmLoss = confirm
  return () => { if (confirmLoss === confirm) confirmLoss = undefined }
}
let hostedOperations = false
let sessionGeneration = 0
export const cmsSessionExpiredEvent = 'cms-session-expired'
export function clearCmsSession() {
  sessionGeneration++
  csrfToken = ''
  hostedOperations = false
  selectCmsOperationsOwner(null)
}
function ensureCurrentSession(generation) {
  if (generation !== sessionGeneration) throw new Error('Redigeringssessionen har ändrats.')
}
function expireSession() {
  if (!csrfToken) return
  clearCmsSession()
  globalThis.window?.dispatchEvent(new Event(cmsSessionExpiredEvent))
}
export const cmsPublicationLockEvent = 'cms-publication-locked'

function requestError(response, message, operationState) {
  if (response.status === 423) globalThis.window?.dispatchEvent(new Event(cmsPublicationLockEvent))
  return Object.assign(new Error(message), { status: response.status, operationState })
}
export function editorItems(result) {
  return Object.assign(result.value.items.map(item => {
    const row = { ...item }
    for (const field of ['content', 'details']) if (typeof row[field] === 'string') row[field] = row[field].replace(/(<img\b[^>]*\bsrc=")\/images\/cms\//gi, '$1/_cms/media/')
    if (row.thumbnail?.startsWith('/images/cms/')) row.thumbnail = row.thumbnail.replace('/images/cms/', '/_cms/media/')
    return row
  }), { revision: result.revision })
}
async function withOperation(path, method, signal, request, label) {
  const scope = hostedOperations && !['GET', 'HEAD'].includes(method) ? operationScope(path) : null
  if (!scope) return request(undefined, signal)
  const id = startCmsOperation(scope, label)
  try {
    const timeout = AbortSignal.timeout(60000)
    const result = await request(id, signal ? AbortSignal.any([signal, timeout]) : timeout)
    if (!result || (path.startsWith('/items/') && (result.id !== scope.split('/')[1] ||
        (method !== 'DELETE' && typeof result.revision !== 'string'))) ||
        (path.startsWith('/content/') && (typeof result.revision !== 'string' || !result.value))) {
      throw new Error('Sparningen kunde inte bekräftas.')
    }
    finishCmsOperation(id)
    return result
  } catch (error) {
    if (['rejected', 'not-started'].includes(error.operationState)) {
      finishCmsOperation(id)
      throw error
    }
    markCmsOperationUnknown(id)
    throw Object.assign(new Error('Åtgärden är ännu inte bekräftad. Kontrollera den under Sparåtgärder.'), { unconfirmed: true })
  }
}
export async function uploadLocalCmsImage(blob) {
  return withOperation('/media', 'POST', undefined, async (id, signal) => {
    const generation = sessionGeneration
    const response = await fetch('/_cms/media', {
      method: 'POST', signal, credentials: 'same-origin', redirect: 'error',
      headers: { 'Content-Type': blob.type, 'X-CMS-CSRF': csrfToken, ...(id ? { 'X-CMS-Operation': id } : {}) },
      body: blob,
    })
    const result = await response.json().catch(() => null)
    ensureCurrentSession(generation)
    if ([401, 403].includes(response.status)) expireSession()
    if (!response.ok) throw requestError(response, result?.error || 'Kunde inte spara bilden lokalt.', result?.operationState)
    if (typeof result?.url !== 'string') throw new Error('Bilduppladdningen kunde inte bekräftas.')
    return result.url
  })
}
export async function localCmsRequest(path, { method = 'GET', body, revision, signal, operationLabel } = {}) {
  return withOperation(path, method, signal, (id, timeout) => send(path, { method, body, revision, signal: timeout, id }), operationLabel)
}
async function send(path, { method, body, revision, signal, id }) {
  const generation = sessionGeneration
  let response
  try {
    response = await fetch('/_cms' + path, {
      method, signal: signal || (method === 'GET' ? AbortSignal.timeout(15000) : undefined),
      credentials: 'same-origin', cache: 'no-store', redirect: 'manual',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'X-CMS-CSRF': csrfToken } : {}),
        ...(revision ? { 'If-Match': revision } : {}),
        ...(id ? { 'X-CMS-Operation': id } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error(method === 'GET' ? 'Anslutningen bröts. Försök igen.' : 'Anslutningen bröts innan åtgärden kunde bekräftas.')
  }
  const value = await response.json().catch(() => null)
  ensureCurrentSession(generation)
  if (response.type === 'opaqueredirect' || [401, 403].includes(response.status)) expireSession()
  if (response.status === 409 && value?.challenge && id && !body?.ack &&
      await confirmLoss?.(value.error, 'Kontrollera sortimentsminskning', 'Bekräfta ändring')) {
    ensureCurrentSession(generation)
    return send(path, { method, body: { ...body, ack: value.challenge }, revision, signal, id })
  }
  if (!response.ok) throw requestError(response, value?.error || 'CMS:et kunde inte nås. Ladda om sidan och kontrollera inloggningen.', value?.operationState)
  if (!value || typeof value !== 'object') throw new Error('Åtgärden kunde inte bekräftas.')
  if (path === '/session' && value.csrfToken) {
    csrfToken = value.csrfToken
    hostedOperations = value.operationReceipts === true
    selectCmsOperationsOwner(value.operationNamespace)
  }
  const readRevision = response.headers.get('X-CMS-Read-Revision')
  if (readRevision) Object.defineProperty(value, 'readRevision', { value: readRevision })
  return value
}
