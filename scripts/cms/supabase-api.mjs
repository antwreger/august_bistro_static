// The CMS API shared by the local Node server and the demo Worker. Never pass a service key to it.
import { Buffer } from 'node:buffer'
import { content, hash, reject } from './supabase-content.mjs'

export const bucket = '/storage/v1/object/august-private/'
export const mediaName = /^[a-f0-9]{64}\.(?:png|jpg|webp)$/

// Without `media` and `storeUpload` the editor can read published images but not add new ones.
export function createCmsApi({ base, anon, origin, media, storeUpload, secure = false }) {
  storeUpload ||= () => reject(400, 'Bilduppladdning är inte påslagen i demon.')

  async function request(path, token, body, mime) {
    const response = await fetch(base + path, { method:body === undefined ? 'GET' : 'POST',
      redirect:'manual', signal:AbortSignal.timeout(15000),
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

  // `body` is only called for methods other than GET, after the origin and CSRF checks.
  return async function api({ method, headers, url, body }, res) {
    const path = url.pathname.slice('/_cms'.length)
    const signingIn = path === '/session' && method === 'POST'
    const upload = path === '/media' && method === 'POST'
    let token = headers.cookie?.match(/(?:^|; )august_d2=([\w.-]+)/)?.[1]
    let data = {}
    if (method !== 'GET') {
      if (headers.origin !== origin || (!signingIn && (!token || headers['x-cms-csrf'] !== hash(token)))) reject(403)
      const bytes = await body(signingIn ? 4096 : 2*1024*1024)
      if (upload) data = bytes
      else if (bytes.length) {
        if (headers['content-type'] !== 'application/json') reject(415)
        try { data = JSON.parse(bytes) } catch { reject() }
        if (!data || typeof data !== 'object') reject()
      }
    }
    if (signingIn) token = await login(data)
    if (!token) reject(401)
    const cookie = (value,age) => res.setHeader('Set-Cookie','august_d2='+value+'; Path=/_cms; HttpOnly; SameSite=Strict; Max-Age='+age+(secure ? '; Secure' : ''))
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
    if (upload) return storeUpload({ data, headers, rpc, request })
    if (method === 'GET' && path.startsWith('/media/') && mediaName.test(path.slice(7))) {
      return request(bucket+path.slice(7),media || token)
    }
    return content({path,method,params:url.searchParams,data,headers,rpc,snapshot,res})
  }
}
