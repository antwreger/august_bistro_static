// Local adapter for the existing CMS. No remote URL or credentials accepted.
import { createHmac } from 'node:crypto'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname } from 'node:path'
import { imageExtension, mediaName } from './local-media.mjs'
import { content, hash, reject } from './supabase-content.mjs'

const host = '127.0.0.1:58430'
const base = 'http://127.0.0.1:58421'
const bucket = '/storage/v1/object/august-private/'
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

async function request(path, token, body, mime) {
  const response = await fetch(base + path, { method:body === undefined ? 'GET' : 'POST',
    redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{apikey:anon, authorization:'Bearer '+token,'content-type':mime || 'application/json'},
    body:mime ? body : JSON.stringify(body) })
  if (response.ok && path.startsWith(bucket) && !mime) return Buffer.from(await response.arrayBuffer())
  const value = await response.json().catch(() => null)
  if (response.ok) return value
  if (response.status >= 500) reject(502)
  if (path.startsWith('/auth/')) reject(401,'Kontrollera inloggningsuppgifter och engångskod.')
  if (mime && (value?.error === 'Duplicate' || value?.code === 'ResourceAlreadyExists')) return
  if (value?.message === 'confirm_loss') {
    const { challenge,category,remaining,recent } = JSON.parse(value.details)
    reject(409, 'Bekräfta sortimentsminskning. '+remaining+' flaskor kvar i '+category+
      '. '+recent+' flaskor har lämnat en kategori under senaste dygnet inklusive denna ändring. Fortsätta?', challenge)
  }
  if ([401,403].includes(response.status)) reject(response.status,'Logga in med ett aktivt redaktörskonto.')
  if (value?.message === 'empty_catalogue') reject(409,'Den sista synliga flaskan får inte tas bort.')
  if (response.status === 409) reject(409,'Ändringen kunde inte sparas. Kontrollera aktuell version.')
  reject(400)
}

async function login({email,password,code}) {
  if (typeof email !== 'string' || typeof password !== 'string' || !/^\d{6}$/.test(code)) reject()
  const session = await request('/auth/v1/token?grant_type=password',anon,{email,password})
  const factor = session.user.factors?.find(f => f.factor_type === 'totp' && f.status === 'verified')
  if (!factor) reject(401,'Kontot behöver en verifierad autentiseringsapp.')
  const prefix = '/auth/v1/factors/'+factor.id
  const challenge = await request(prefix+'/challenge',session.access_token,{})
  return (await request(prefix+'/verify',session.access_token,{challenge_id:challenge.id,code})).access_token
}

async function api(req,res,url) {
  const {headers,method} = req
  const path = url.pathname.slice('/_cms'.length)
  const signingIn = path === '/session' && method === 'POST'
  const upload = path === '/media' && method === 'POST'
  let token = headers.cookie?.match(/(?:^|; )august_d2=([\w.-]+)/)?.[1]
  let data = {}
  if (method !== 'GET') {
    if (headers.origin !== 'http://'+host || (!signingIn && (!token || headers['x-cms-csrf'] !== hash(token)))) reject(403)
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > (signingIn ? 4096 : 2*1024*1024)) reject(413)
      chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks)
    if (upload) data = bytes
    else if (bytes.length) {
      if (headers['content-type'] !== 'application/json') reject(415)
      try { data = JSON.parse(bytes) } catch { reject() }
      if (!data || typeof data !== 'object') reject()
    }
  }
  if (signingIn) token = await login(data)
  if (!token) reject(401)
  const cookie = (value,age) => res.setHeader('Set-Cookie','august_d2='+value+'; Path=/_cms; HttpOnly; SameSite=Strict; Max-Age='+age)
  if (path === '/session' && method === 'DELETE') {
    cookie('',0)
    await request('/auth/v1/logout?scope=local',token,{})
    return {closed:true}
  }
  const rpc = (name,args={}) => request('/rest/v1/rpc/august_'+name,token,args)
  const snapshot = await rpc('review')
  if (path === '/session' && (method === 'GET' || signingIn)) {
    const {sub,exp} = JSON.parse(Buffer.from(token.split('.')[1],'base64url'))
    if (signingIn) cookie(token,exp-Math.floor(Date.now()/1000))
    return {csrfToken:hash(token),expiresAt:exp*1000,operationNamespace:sub,operationReceipts:true}
  }
  const operation = /^\/operations\/([a-f0-9-]{36})(\/cancel)?$/.exec(path)
  if (operation && method === (operation[2] ? 'POST' : 'GET')) {
    const result = operation[2] ? await rpc('commit',{p_op:operation[1],p_action:'cancel'}) : await rpc('receipt',{p_op:operation[1]})
    return !result ? {state:'pending'} : result.state === 'cancelled' ? result : {state:'confirmed',result}
  }
  if (upload) {
    const mime = headers['content-type']
    imageExtension(data,mime)
    // Decode before storage, limit pixel count and strip metadata.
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
  if (method === 'GET' && path.startsWith('/media/') && mediaName.test(path.slice(7))) {
    return request(bucket+path.slice(7),media)
  }
  return content({path,method,params:url.searchParams,data,headers,rpc,snapshot,res})
}

const mimeTypes = {'.ico':'image/x-icon','.ttf':'font/ttf','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'}
createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
  try {
    if (req.headers.host !== host || req.headers['sec-fetch-site'] === 'cross-site') reject(403)
    const url = new URL(req.url,'http://'+host)
    let path = url.pathname
    let value
    if (path.startsWith('/_cms/')) value = await api(req,res,url)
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
