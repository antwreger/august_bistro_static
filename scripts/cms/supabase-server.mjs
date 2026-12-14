// Local adapter for the existing CMS. No remote URL or credentials accepted.
import { createHmac } from 'node:crypto'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname } from 'node:path'
import { imageExtension } from './local-media.mjs'
import { hash, reject } from './supabase-content.mjs'
import { bucket, createCmsApi } from './supabase-api.mjs'

const host = '127.0.0.1:58430'
const base = 'http://127.0.0.1:58421'
// Bootstrap a time-limited local Storage token. Never pass a service key to the request handler.
async function localKeys() {
  const env = Object.fromEntries(execFileSync('supabase',['status','-o','env'],{
    encoding:'utf8',stdio:['ignore','pipe','ignore'],
  }).split('\n').map(l => l.match(/^(\w+)="(.*)"$/)?.slice(1)).filter(Boolean))
  if (env.API_URL !== base || !env.ANON_KEY || !env.JWT_SECRET || existsSync('supabase/.temp/project-ref') ||
      JSON.parse(await readFile('supabase/config.jsonc','utf8')).project_id !== 'august-bistro-stage1') throw Error('Lokalt Supabase-projekt krävs.')
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const claims = {role:'authenticated',august_media:'ingest',exp:Math.floor(Date.now()/1000)+3600}
  const unsigned = encode({alg:'HS256',typ:'JWT'})+'.'+encode(claims)
  const signature = createHmac('sha256',env.JWT_SECRET).update(unsigned).digest('base64url')
  return { anon:env.ANON_KEY, media:unsigned+'.'+signature }
}
const {anon,media} = await localKeys()

// Decode before storage, limit pixel count and strip metadata.
async function storeUpload({ data, headers, rpc, request }) {
  const mime = headers['content-type']
  imageExtension(data,mime)
  try {
    const image = sharp(data,{ limitInputPixels:16000000, failOn:'warning' })
    const {width,height,pages} = await image.metadata()
    if (!width || !height || width > 8192 || height > 8192 || pages > 1) reject(415)
    data = await image.autoOrient().toBuffer()
  } catch { reject(415,'Bilden kunde inte läsas eller är för stor.') }
  const name = hash(data)+'.'+imageExtension(data,mime)
  await request(bucket+name,media,data,mime)
  const result = await rpc('commit',{p_op:headers['x-cms-operation'],p_action:'media',p_id:name})
  if (!result.url) reject(409)
  return result
}

const api = createCmsApi({ base, anon, media, storeUpload, origin:'http://'+host })

async function readBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) reject(413)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

const mimeTypes = {'.ico':'image/x-icon','.ttf':'font/ttf','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'}
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
  try {
    if (req.headers.host !== host || req.headers['sec-fetch-site'] === 'cross-site') reject(403)
    const url = new URL(req.url,'http://'+host)
    let path = url.pathname
    let value
    if (path.startsWith('/_cms/')) value = await api({ method:req.method, headers:req.headers, url, body:limit => readBody(req,limit) },res)
    else {
      if (req.method !== 'GET') reject(405)
      if (/^\/ab-admin-portal(?:\/(bottles|menu|hours|contact|news|tastings))?\/?$/.test(path)) path = path.replace(/\/?$/, '/index.html')
      else {
        path = path.replaceAll('%20',' ')
        if (!/^\/(?:(_astro|images|fonts)\/[\w. /-]+|favicon(?:-16x16|-32x32)?[.](?:png|ico))$/.test(path) ||
            path.includes('..') || !Object.hasOwn(mimeTypes,extname(path))) reject(404)
      }
      value = await readFile('.local-cms/direct'+path).catch(() => reject(404))
    }
    const binary = Buffer.isBuffer(value)
    res.setHeader('Content-Type',binary ? mimeTypes[extname(path)] : 'application/json')
    res.end(binary ? value : JSON.stringify(value))
  } catch (error) {
    const status = error.status || 500
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(status >= 500 ? {error:'Servern kunde inte bekräfta åtgärden.'} :
      {error:error.message,challenge:error.challenge,operationState:'rejected'}))
  }
}).listen(58430,'127.0.0.1',() => console.log('http://'+host+'/ab-admin-portal/'))
