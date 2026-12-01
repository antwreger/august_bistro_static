let csrfToken = ''
export async function localCmsRequest(path, { method = 'GET', body, revision } = {}) {
  const response = await fetch('/_cms' + path, {
    method, credentials: 'same-origin', cache: 'no-store',
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(method !== 'GET' ? { 'X-CMS-CSRF': csrfToken } : {}),
      ...(revision ? { 'If-Match': revision } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const value = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(value.error || 'Det lokala CMS:et kunde inte nås.'), { status: response.status })
  if (value.csrfToken) csrfToken = value.csrfToken
  return value
}
