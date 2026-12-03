let csrfToken = ''
export const cmsPublicationLockEvent = 'cms-publication-locked'

function requestError(response, message) {
  if (response.status === 423) globalThis.window?.dispatchEvent(new Event(cmsPublicationLockEvent))
  return Object.assign(new Error(message), { status: response.status })
}
export function editorItems(result) {
  return Object.assign(result.value.items.map(item => {
    const row = { ...item }
    for (const field of ['content', 'details']) if (typeof row[field] === 'string') row[field] = row[field].replace(/(<img\b[^>]*\bsrc=")\/images\/cms\//gi, '$1/_cms/media/')
    if (row.thumbnail?.startsWith('/images/cms/')) row.thumbnail = row.thumbnail.replace('/images/cms/', '/_cms/media/')
    return row
  }), { revision: result.revision })
}
export async function uploadLocalCmsImage(blob) {
  const response = await fetch('/_cms/media', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type, 'X-CMS-CSRF': csrfToken }, body: blob })
  const result = await response.json()
  if (!response.ok) throw requestError(response, result.error || 'Kunde inte spara bilden lokalt.')
  return result.url
}
export async function localCmsRequest(path, { method = 'GET', body, revision } = {}) {
  let response
  try {
    response = await fetch('/_cms' + path, {
      method, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'X-CMS-CSRF': csrfToken } : {}),
        ...(revision ? { 'If-Match': revision } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error(method === 'GET' ? 'Anslutningen bröts. Försök igen.' : 'Anslutningen bröts innan åtgärden kunde bekräftas. Försök igen.')
  }
  const value = await response.json().catch(() => null)
  if (!response.ok) throw requestError(response, value?.error || 'CMS:et kunde inte nås. Ladda om sidan och kontrollera inloggningen.')
  if (!value || typeof value !== 'object') throw new Error('Åtgärden kunde inte bekräftas. Kontrollera innehållet och försök igen.')
  if (value.csrfToken) csrfToken = value.csrfToken
  return value
}
