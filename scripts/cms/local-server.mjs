import { createServer } from 'node:http'
import { LocalMedia } from './local-media.mjs'
import { randomBytes } from 'node:crypto'
import { cmsError } from './local-store.mjs'

const loopback = host => ['127.0.0.1', 'localhost', '[::1]'].includes(host)
export function createLocalCmsServer({ store, publisher, origins = ['http://127.0.0.1:4321', 'http://localhost:4321'] }) {
  if (origins.some(origin => { const url = new URL(origin); return !loopback(url.hostname) || url.protocol !== 'http:' })) throw new Error('Only local HTTP origins are permitted.')
  const sessions = new Map()
  let publishing = null
  const write = operation => {
    if (publishing) throw cmsError(423, 'Publicering pågår. Redigeringen öppnas när den är klar.')
    return operation()
  }
  const media = new LocalMedia(store)
  const send = (res, status, value, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers })
    res.end(JSON.stringify(value))
  }
  const readBody = async req => {
    if (!req.headers['content-type']?.startsWith('application/json')) throw cmsError(415, 'JSON krävs.')
    const chunks = []; let size = 0
    for await (const chunk of req) { size += chunk.length; if (size > 65536) throw cmsError(413, 'För stor förfrågan.'); chunks.push(chunk) }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw cmsError(400, 'Ogiltig JSON.') }
  }
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://' + req.headers.host)
      if (!loopback(url.hostname)) throw cmsError(403, 'CMS:et är endast tillgängligt lokalt.')
      const path = url.pathname.replace(/^\/_cms/, '')
      if (!url.pathname.startsWith('/_cms/')) throw cmsError(404, 'Sidan finns inte.')
      const unsafe = !['GET', 'HEAD'].includes(req.method)
      if (unsafe && !origins.includes(req.headers.origin)) throw cmsError(403, 'Otillåtet ursprung.')
      if (path === '/session' && req.method === 'POST') {
        await readBody(req)
        for (const [key, session] of sessions) if (session.expires < Date.now()) sessions.delete(key)
        if (sessions.size >= 50) throw cmsError(429, 'För många lokala sessioner.')
        const token = randomBytes(32).toString('hex'), csrf = randomBytes(32).toString('hex')
        sessions.set(token, { csrf, expires: Date.now() + 8 * 60 * 60 * 1000 })
        return send(res, 200, { csrfToken: csrf, localOnly: true }, { 'Set-Cookie': `cms_local_session=${token}; HttpOnly; SameSite=Strict; Path=/_cms; Max-Age=28800` })
      }
      const token = req.headers.cookie?.match(/(?:^|;\s*)cms_local_session=([a-f0-9]+)/)?.[1]
      const session = sessions.get(token)
      if (!session || session.expires < Date.now()) throw cmsError(401, 'Öppna en lokal redigeringssession.')
      if (unsafe && req.headers['x-cms-csrf'] !== session.csrf) throw cmsError(403, 'Ogiltig säkerhetskod. Öppna sessionen igen.')
      if (path === '/session' && req.method === 'GET') return send(res, 200, { csrfToken: session.csrf, localOnly: true })
      if (path === '/session' && req.method === 'DELETE') {
        sessions.delete(token)
        return send(res, 200, { ok: true }, { 'Set-Cookie': 'cms_local_session=; HttpOnly; SameSite=Strict; Path=/_cms; Max-Age=0' })
      }
      if (path === '/media' && req.method === 'POST') {
        const chunks = []; let size = 0
        for await (const chunk of req) { size += chunk.length; if (size > 1024 * 1024) throw cmsError(413, 'Bilden får vara högst 1 MB.'); chunks.push(chunk) }
        return send(res, 200, await write(() => media.save(Buffer.concat(chunks), req.headers['content-type'])))
      }
      if (path.startsWith('/media/') && req.method === 'GET') {
        const name = path.slice('/media/'.length), bytes = await store.serial(() => media.read(name))
        res.writeHead(200, { 'Content-Type': name.endsWith('.jpg') ? 'image/jpeg' : name.endsWith('.png') ? 'image/png' : 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" })
        return res.end(bytes)
      }
      if (path === '/items' && req.method === 'GET') return send(res, 200, await store.serial(() => store.list()))
      if (path === '/items/deleted' && req.method === 'GET') return send(res, 200, await store.serial(() => store.deleted()))
      if (path === '/publication' && req.method === 'GET') {
        const status = publishing ? { ...await publishing, running: true } : await store.serial(() => publisher.status())
        return send(res, 200, status)
      }
      if (path === '/publish' && req.method === 'POST') {
        await readBody(req)
        if (publishing) throw cmsError(423, 'Publicering pågår. Redigeringen öppnas när den är klar.')
        publishing = store.serial(() => publisher.status())
        try {
          await publishing
          return send(res, 200, await publisher.publish())
        } catch { throw cmsError(503, 'Publiceringen misslyckades.') }
        finally { publishing = null }
      }
      const document = path.match(/^\/content\/(menu|hours|contact|news|tastings)(?:\/(history|restore))?$/)
      if (document) {
        const [, key, action] = document
        if (!action && req.method === 'GET') return send(res, 200, await store.serial(async () => {
          const result = await store.readDocument(key)
          if (!result) throw cmsError(404, 'Innehållet finns inte.')
          return { value: result.value, revision: result.revision }
        }))
        if (!action && req.method === 'PUT') {
          const value = await readBody(req)
          return send(res, 200, await write(() => store.saveDocument(key, value)))
        }
        if (action === 'history' && req.method === 'GET') {
          const version = url.searchParams.get('version')
          return send(res, 200, await store.serial(() => version === null
            ? store.documentHistory(key) : store.documentHistoryVersion(key, version)))
        }
        if (action === 'restore' && req.method === 'POST') {
          const body = await readBody(req)
          return send(res, 200, await write(() => store.restoreDocument(key, body.commit, body.revision)))
        }
        throw cmsError(405, 'Metoden stöds inte.')
      }
      const match = path.match(/^\/items\/([^/]+)(?:\/(history|restore))?$/)
      if (!match) throw cmsError(404, 'Funktionen finns inte.')
      const [, id, action] = match
      if (!action && req.method === 'PUT') {
        const value = await readBody(req)
        return send(res, 200, await write(() => store.save(id, value)))
      }
      if (!action && req.method === 'DELETE') return send(res, 200, await write(() => store.remove(id, req.headers['if-match'])))
      if (action === 'history' && req.method === 'GET') {
        const version = url.searchParams.get('version')
        return send(res, 200, await store.serial(() => version === null
          ? store.history(id) : store.historyVersion(id, version)))
      }
      if (action === 'restore' && req.method === 'POST') {
        const body = await readBody(req)
        return send(res, 200, await write(() => store.restore(id, body.commit, body.revision)))
      }
      throw cmsError(405, 'Metoden stöds inte.')
    } catch (error) {
      send(res, error.status || 500, { error: error.status ? error.message : 'Det lokala CMS:et kunde inte utföra åtgärden.' })
    }
  })
}
