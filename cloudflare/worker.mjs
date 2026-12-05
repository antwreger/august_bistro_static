import { authenticate, createSession, verifySession, sessionCookie } from './access.mjs'
import { GithubContent } from './github-content.mjs'
import { HostedStore } from './content-store.mjs'
import { HostedPublisher } from './publication.mjs'
import { fail, hex, uuid, encode } from './validation.mjs'

const commonHeaders = { 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "connect-src 'self'; form-action 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" }
const json = (value, status = 200, extra = {}) => Response.json(value, { status, headers: { ...commonHeaders, 'Cache-Control': 'private, no-store', ...extra } })
async function body(request, max = 65536) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw fail(415, 'JSON krävs.')
  const bytes = await readBytes(request, max)
  try { return JSON.parse(new TextDecoder().decode(bytes)) } catch { throw fail(400, 'Ogiltig JSON.') }
}
async function readBytes(request, max) {
  if (Number(request.headers.get('Content-Length')) > max) throw fail(413, 'För stor förfrågan.')
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader(), chunks = []; let size = 0
  while (true) {
    const { value, done } = await reader.read(); if (done) break
    size += value.length
    if (size > max) { await reader.cancel(); throw fail(413, 'För stor förfrågan.') }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size); let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  return bytes
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
  }
  return value
}
const digest = async bytes => hex(await crypto.subtle.digest('SHA-256', bytes))
const operationOwner = identity => digest(encode([identity.sub, identity.email.toLowerCase()]))
const operationNamespace = (identity, env) => digest(encode([identity.sub, identity.email.toLowerCase(),
  env.CONTENT_OWNER, env.CONTENT_REPOSITORY, env.BETA_CONTENT_BRANCH]))
async function operationFor(request, identity, path, payload, mediaType) {
  const id = request.headers.get('X-CMS-Operation')
  if (id === null) return undefined
  if (!uuid.test(id)) throw fail(400, 'Ogiltigt åtgärds-ID.')
  const body = payload instanceof Uint8Array ? await digest(payload) : canonical(payload)
  const binding = await digest(encode([request.method, path, request.headers.get('If-Match'), mediaType, body]))
  return { id, owner: await operationOwner(identity), binding }
}

function githubFactory() {
  let config, client
  return env => {
    const next = [env.CONTENT_OWNER, env.CONTENT_REPOSITORY, env.GITHUB_CONTENT_TOKEN, env.BETA_CONTENT_BRANCH]
    if (!config || next.some((part, index) => part !== config[index])) {
      const [owner, repository, token, branch] = next
      client = new GithubContent({ owner, repository, token, branch })
      config = next
    }
    return client
  }
}

// Dependency injection supports signed-token and HTTP tests; production uses
// the real Access verifier and GitHub client, with no development bypass.
export function createWorker({ auth = authenticate, gitFactory = githubFactory(), storeFactory = (git, options) => new HostedStore(git, options) } = {}) {
  return { async fetch(request, env) {
    try {
      const identity = await auth(request, env), url = new URL(request.url)
      if (!url.pathname.startsWith('/_cms/')) {
        if (!['GET','HEAD'].includes(request.method)) return json({ error: 'Metoden stöds inte.' }, 405)
        const response = await env.ASSETS.fetch(request)
        const result = new Response(response.body, response)
        for (const [key, value] of Object.entries(commonHeaders)) result.headers.set(key, value)
        return result
      }
      const unsafe = !['GET','HEAD'].includes(request.method)
      if (url.origin !== env.BETA_ORIGIN || (unsafe && request.headers.get('Origin') !== env.BETA_ORIGIN)) throw fail(403, 'Otillåtet ursprung.')
      const path = url.pathname.slice('/_cms'.length)
      if (path === '/session' && request.method === 'POST') {
        await body(request)
        const session = await createSession(identity, env)
        return json({ csrfToken: session.csrfToken, expiresAt: session.expiresAt, operationNamespace: await operationNamespace(identity, env), localOnly: false, operationReceipts: true }, 200, { 'Set-Cookie': session.cookie })
      }
      const session = await verifySession(request, identity, env, unsafe)
      if (path === '/session' && request.method === 'GET') return json({ ...session, operationNamespace: await operationNamespace(identity, env), operationReceipts: true })
      if (path === '/session' && request.method === 'DELETE') return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) })
      const git = gitFactory(env), publisher = new HostedPublisher(git, env)
      const store = storeFactory(git, { assertEditable: snapshot => publisher.assertEditable(snapshot) })
      const operation = path.match(/^\/operations\/([a-f0-9-]+)(\/cancel)?$/)
      if (operation) {
        const [, id, cancel] = operation
        if (!uuid.test(id)) throw fail(400, 'Ogiltigt åtgärds-ID.')
        if (request.method !== (cancel ? 'POST' : 'GET')) throw fail(405, 'Metoden stöds inte.')
        if (cancel) await body(request)
        const result = await store.operationStatus({ id, owner: await operationOwner(identity) }, !!cancel)
        return json(result, result.state === 'unknown' ? 202 : 200)
      }
      if (path === '/publication/retire' && request.method === 'POST') {
        return json(await publisher.retireUnclaimed((await body(request))?.requestId))
      }
      if (path === '/publication/release/retire' && request.method === 'POST') {
        return json(await publisher.retirePrepared((await body(request))?.releaseId))
      }
      if (path === '/publish' && request.method === 'POST') { await body(request); return json(await publisher.publish(), 202) }
      if (path === '/publication' && request.method === 'GET') {
        return json(url.searchParams.get('detail') === 'summary'
          ? await publisher.summary(await git.readSnapshot()) : await publisher.status())
      }
      if (path === '/publication/changes' && request.method === 'GET') {
        return json(await publisher.changes(url.searchParams.get('head'), url.searchParams.get('published')))
      }
      if (path === '/items' && request.method === 'GET') {
        const snapshot = await git.readSnapshot()
        return json(await store.list(snapshot), 200, { 'X-CMS-Read-Revision': snapshot.files.get('catalogue.json') })
      }
      if (path === '/items/deleted' && request.method === 'GET') return json((await git.readJson(await git.readSnapshot(), 'deleted.json'))?.value.items || [])
      if (path === '/media' && request.method === 'POST') {
        const bytes = await readBytes(request, 1024 * 1024), type = request.headers.get('Content-Type')
        return json(await store.saveMedia(bytes, type, await operationFor(request, identity, path, bytes, type)))
      }
      const media = path.match(/^\/media\/([a-f0-9]{64}\.(?:png|webp|jpg))$/)
      if (media && request.method === 'GET') {
        const entry = await git.read(await git.readSnapshot(), 'media/' + media[1])
        if (!entry) throw fail(404, 'Bilden finns inte.')
        return new Response(entry.bytes, { headers: { ...commonHeaders, 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'", 'Content-Type': media[1].endsWith('.jpg') ? 'image/jpeg' : media[1].endsWith('.png') ? 'image/png' : 'image/webp' } })
      }
      const document = path.match(/^\/content\/(menu|hours|contact|news|tastings)(?:\/(history|restore))?$/)
      if (document) {
        const [, key, action] = document, file = `content/${key}.json`
        if (!action && request.method === 'GET') {
          const entry = await git.readJson(await git.readSnapshot(), file)
          if (!entry) throw fail(404, 'Innehållet finns inte.')
          return json(entry)
        }
        if (!action && request.method === 'PUT') { const data = await body(request); return json(await store.saveDocument(key, data, await operationFor(request, identity, path, data))) }
        if (action === 'history' && request.method === 'GET') {
          const snapshot = await git.readSnapshot(), version = url.searchParams.get('version')
          return json(version === null ? await store.history(file) : await store.historyVersion(file, version, snapshot))
        }
        if (action === 'restore' && request.method === 'POST') { const data = await body(request); return json(await store.restoreDocument(key, data?.commit, data?.revision, await operationFor(request, identity, path, data))) }
        throw fail(405, 'Metoden stöds inte.')
      }
      const item = path.match(/^\/items\/([^/]+)(?:\/(history|restore))?$/)
      if (item) {
        const [, id, action] = item, file = store.path(id)
        if (!action && request.method === 'GET') {
          const entry = await git.readJson(await git.readSnapshot(), file)
          return json({ item: entry ? { ...entry.value, revision: entry.revision } : null })
        }
        if (!action && request.method === 'PUT') { const data = await body(request); return json(await store.save(id, data, await operationFor(request, identity, path, data))) }
        if (!action && request.method === 'DELETE') {
          if (request.body && (await readBytes(request, 1)).byteLength) throw fail(400, 'Borttagning tar ingen JSON-data.')
          return json(await store.remove(id, request.headers.get('If-Match'), await operationFor(request, identity, path)))
        }
        if (action === 'history' && request.method === 'GET') {
          const snapshot = await git.readSnapshot(), version = url.searchParams.get('version')
          return json(version === null ? await store.history(file) : await store.historyVersion(file, version, snapshot))
        }
        if (action === 'restore' && request.method === 'POST') { const data = await body(request); return json(await store.restore(id, data?.commit, data?.revision, await operationFor(request, identity, path, data))) }
        throw fail(405, 'Metoden stöds inte.')
      }
      throw fail(404, 'Funktionen finns inte.')
    } catch (error) {
      const operationState = error.operationState ||
        (request.headers.has('X-CMS-Operation') && [400, 401, 403, 413, 415, 423].includes(error.status) ? 'not-started' : undefined)
      return json({ error: error.status ? error.message : 'CMS:et kunde inte utföra åtgärden.', operationState }, error.status || 500)
    }
  } }
}
export default createWorker()
