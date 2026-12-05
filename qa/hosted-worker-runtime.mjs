import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { realpathSync } from 'node:fs'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { fixture } from './helpers/github-fixture.mjs'
import { DEFAULT_CONTACT } from '../src/utils/siteContent.js'
import { releaseProtocol, requestPath } from '../cloudflare/publication-release.mjs'
const requireWrangler = createRequire(realpathSync(process.env.WRANGLER_PACKAGE || 'node_modules/wrangler/package.json'))
const { Miniflare, convertV4MiniflareOptions } = requireWrangler('miniflare'), { build } = requireWrangler('esbuild')
const bundle = await build({ entryPoints:['cloudflare/worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,conditions:['workerd','worker','browser'] })
const branch = 'dashboard-test'
const pinned = process.env.QA_PINNED_PUBLICATION === '1'
const f = fixture(branch), pair = await generateKeyPair('RS256'), jwk = await exportJWK(pair.publicKey)
jwk.kid='runtime-test'; jwk.alg='RS256'
const origin=process.env.QA_SITE_DIR ? 'http://localhost:4326' : 'https://beta.example.test', issuer='https://august-bistro.cloudflareaccess.com'
f.state.setFile('catalogue.json',{schemaVersion:2,items:[]})
f.state.setFile('deleted.json',{items:[]})
f.state.setFile('content/contact.json',DEFAULT_CONTACT)
f.state.setFile('content/news.json',{items:[]})
// Every outbound request is mocked; no production API or real repo is used.
const assets=process.env.QA_SITE_DIR ? (await import('./helpers/hosted-browser.mjs')).assets : async()=>new Response('<html><h1>Static test page</h1></html>',{headers:{'Content-Type':'text/html'}})
const mf = new Miniflare(convertV4MiniflareOptions({ modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-12-01',bindings:{ TEAM_DOMAIN:issuer,ACCESS_AUD:'runtime-app',BETA_ADMIN_EMAIL:'owner@example.test',BETA_ORIGIN:origin,BETA_CONTENT_BRANCH:branch,CMS_SESSION_SECRET:'runtime-test-secret-only-long-enough-12345',CONTENT_OWNER:'example',CONTENT_REPOSITORY:'august-content-beta',GITHUB_CONTENT_TOKEN:'fixture-secret', ...(pinned && { CMS_PUBLICATION_PROTOCOL: releaseProtocol }) },serviceBindings:{ ASSETS:assets },outboundService:async request=>{
  const url=new URL(request.url)
  if(url.origin===issuer && url.pathname==='/cdn-cgi/access/certs') return Response.json({keys:[jwk]})
  if(url.origin==='https://api.github.com') return f.client.fetcher(request.url,{method:request.method,redirect:'manual',headers:{Authorization:request.headers.get('Authorization')},body:['GET','HEAD'].includes(request.method)?undefined:await request.text()})
  throw Error('Unexpected outbound request: '+url.origin)
} }))
try {
  const jwt=await new SignJWT({email:'owner@example.test'}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).setSubject('owner').setIssuer(issuer).setAudience('runtime-app').setIssuedAt().setExpirationTime('1h').sign(pair.privateKey)
  const call=(path,options={})=>mf.dispatchFetch(origin+path,{...options,headers:{'Cf-Access-Jwt-Assertion':jwt,...options.headers}})
  assert.equal((await mf.dispatchFetch(origin)).status,403)
  const page=await call('/'); assert.equal(page.status,200); assert.match(page.headers.get('X-Robots-Tag'),/noindex/)
  const session=await call('/_cms/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal(session.status,200)
  const cookie=session.headers.get('Set-Cookie').split(';')[0],{csrfToken}=await session.json()
  const headers={Cookie:cookie,Origin:origin,'Content-Type':'application/json','X-CMS-CSRF':csrfToken}
  const itemsResponse=await call('/_cms/items',{headers})
  assert.equal(itemsResponse.status,200,await itemsResponse.clone().text())
  const reuseStart=f.calls.length
  const [inventory, summary]=await Promise.all([
    call('/_cms/items',{headers}),call('/_cms/publication?detail=summary',{headers}),
  ])
  assert.equal(inventory.status,200)
  const status=await summary.json()
  assert.equal(inventory.headers.get('X-CMS-Read-Revision'),status.revisions.bottles)
  assert.equal(Object.hasOwn(status,'pendingCount'),false)
  assert.equal(f.calls.slice(reuseStart).length,4)
  assert.ok(f.calls.slice(reuseStart).every(call=>!call.path || call.path==='/git/ref/heads/'+branch))
  assert.equal((await call('/_cms/content/contact',{method:'PUT',headers:{...headers,'X-CMS-CSRF':'bad'},body:'{}'})).status,403)
  const current=await f.client.readJson(await f.client.snapshot(),'content/news.json')
  const operationId=crypto.randomUUID()
  const result=await call('/_cms/content/news',{method:'PUT',headers:{...headers,'X-CMS-Operation':operationId},body:JSON.stringify({revision:current.revision,value:{items:[{id:'runtime-post',title:'Test',date:'2026-12-01',content:'<p onclick="bad()">Åäö<script>bad()</script><a href="javascript:bad()">Länk</a><img src="https://evil.test/image.png"><strong>Text</strong></p>'}]}})})
  assert.equal(result.status,200,await result.clone().text())
  const saved=await result.json()
  const clean=saved.value.items[0].content
  const operationReport=await call('/_cms/operations/'+operationId,{headers})
  assert.equal(operationReport.status,200)
  assert.equal((await operationReport.json()).result.revision,saved.revision)
  assert.equal((await mf.dispatchFetch(origin+'/_cms/operations/'+operationId)).status,403)
  assert.match(clean,/Åäö/); assert.match(clean,/<strong>Text<\/strong>/)
  for(const unsafe of ['onclick','script','javascript:','evil.test']) assert.equal(clean.includes(unsafe),false)
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z5fsAAAAASUVORK5CYII=','base64')
  const upload=await call('/_cms/media',{method:'POST',headers:{...headers,'Content-Type':'image/png'},body:bytes})
  assert.equal(upload.status,200,await upload.clone().text())
  const media=await upload.json(), image=await call(media.url,{headers})
  assert.equal(image.headers.get('Content-Type'),'image/png')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),bytes)
  const publication=await call('/_cms/publish',{method:'POST',headers,body:'{}'})
  assert.equal(publication.status,202,await publication.clone().text())
  assert.equal((await publication.json()).running,true)
  if (pinned) {
    const request = f.value(requestPath)
    assert.equal(request.protocol, releaseProtocol)
    const pinnedFiles = f.entriesAt(request.contentCommit)
    const later = { ...saved.value, items: saved.value.items.map(row => ({ ...row, title: 'Sparad efter publiceringsstart' })) }
    const change = await call('/_cms/content/news', {
      method: 'PUT', headers: { ...headers, 'If-Match': saved.revision, 'X-CMS-Operation': crypto.randomUUID() },
      body: JSON.stringify({ revision: saved.revision, value: later }),
    })
    assert.equal(change.status, 200, await change.clone().text())
    assert.equal(f.value('content/news.json').items[0].title, later.items[0].title)
    assert.deepEqual(f.entriesAt(request.contentCommit), pinnedFiles)
    assert.equal(f.calls.filter(call => call.path.endsWith('/dispatches')).length, 1)
  }
  if(process.env.QA_SITE_DIR) await (await import('./helpers/hosted-browser.mjs')).runBrowser({mf,jwt,f,origin})
  console.log(JSON.stringify({runtime:'Cloudflare workerd / Miniflare',signedAccess:true,sessionCsrf:true,nativeHtmlRewriter:true,privateMedia:true,warmAuthorizedReadReuse:true,separatePublicationDispatch:true,...(pinned && { editDuringPinnedPublication:true }),unexpectedOutboundRequests:0}))
} finally { await mf.dispose() }
