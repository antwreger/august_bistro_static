import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { fixture } from './helpers/github-fixture.mjs'
import { HostedStore } from '../cloudflare/content-store.mjs'
import { HostedPublisher } from '../cloudflare/publication.mjs'
import { authenticate } from '../cloudflare/access.mjs'
import { createWorker } from '../cloudflare/worker.mjs'
import { blobSha, encode, fingerprint, documentValue } from '../cloudflare/validation.mjs'
import { sanitizeRichTextHtml } from '../src/utils/sanitizeHtml.js'
import { DEFAULT_CONTACT } from '../src/utils/siteContent.js'
import { syncBetaIndex } from '../scripts/sync-beta-index.mjs'

const id='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222'
const row=(id,name='Test whisky')=>({id,name,category:'whiskey',category_slug:'whiskey',price_text:'25',is_active:true,metadata:{lagerantal:7}})
async function setup(branch) {
  const f=fixture(branch), rows=[row(id),row(other,'Annan whisky')]
  for (const item of rows) f.state.setFile(`bottles/${item.id}.json`,item)
  const snapshot=await f.client.snapshot()
  f.state.setFile('catalogue.json',{schemaVersion:2,items:rows.map(item=>({...item,revision:snapshot.files.get(`bottles/${item.id}.json`)}))})
  f.state.setFile('deleted.json',{items:[]})
  f.state.setFile('content/contact.json',DEFAULT_CONTACT)
  f.state.setFile('content/news.json',{items:[]})
  const store=new HostedStore(f.client,{cleanHtml:sanitizeRichTextHtml})
  return {...f,store}
}
test('hosted bottle edits keep unrelated files, revisions, private stock and IDs',async()=>{
  const f=await setup(), snapshot=await f.client.snapshot(), rows=await f.store.list(snapshot), before=f.files().get(`bottles/${other}.json`)
  const item={...rows[0],name:'Ändrad whisky'}
  const result=await f.store.save(id,{item,revision:rows[0].revision})
  assert.equal(f.value(`bottles/${id}.json`).name,item.name)
  assert.equal(f.value(`bottles/${id}.json`).metadata.lagerantal,7)
  assert.equal(f.files().get(`bottles/${other}.json`),before)
  assert.equal(result.revision,await blobSha(encode(f.value(`bottles/${id}.json`))))
  const head=f.state.head
  await f.store.save(id,{item,revision:rows[0].revision}) // lost-response retry
  assert.equal(f.state.head,head)
  await assert.rejects(f.store.save(id,{item:{...item,name:'Stale'},revision:rows[0].revision}),error=>error.status===409)
})
test('hosted delete/restore and individual history preserve latest private fields',async()=>{
  const f=await setup(), rows=await f.store.list(await f.client.snapshot())
  await f.store.remove(id,rows[0].revision)
  assert.equal(f.files().has(`bottles/${id}.json`),false)
  const deleted=f.value('deleted.json').items[0]
  const history=await f.store.history(`bottles/${id}.json`)
  assert.equal(history[0].restorable,false)
  await f.store.restore(id,deleted.restoreCommit,null)
  assert.equal(f.value(`bottles/${id}.json`).metadata.lagerantal,7)
  assert.equal(f.value('deleted.json').items.length,0)
  const restored=(await f.store.list(await f.client.snapshot())).find(row=>row.id===id)
  await f.store.save(id,{item:{...restored,name:'Concurrent edit after restore'},revision:restored.revision})
  await assert.rejects(f.store.restore(id,history.find(entry=>entry.restorable).commit,null),error=>error.status===409)
})
test('simultaneous edits to different bottles preserve both index entries and last-bottle guard',async()=>{
  const f=await setup(), rows=await f.store.list(await f.client.snapshot())
  f.state.race=()=>{
    const changed={...row(other),name:'Concurrent other bottle'}
    f.state.setFile(`bottles/${other}.json`,changed)
    const items=f.value('catalogue.json').items.map(item=>item.id===other?{...changed,revision:f.files().get(`bottles/${other}.json`)}:item)
    f.state.setFile('catalogue.json',{schemaVersion:2,items})
  }
  await f.store.save(id,{item:{...rows[0],name:'My bottle edit'},revision:rows[0].revision})
  const after=await f.store.list(await f.client.snapshot())
  assert.equal(after.find(item=>item.id===other).name,'Concurrent other bottle')
  assert.equal(after.find(item=>item.id===id).name,'My bottle edit')
  await f.store.remove(id,after.find(item=>item.id===id).revision)
  await assert.rejects(f.store.remove(other,after.find(item=>item.id===other).revision),error=>error.status===409)
})
test('private index drift stops saves; content documents reject stale writes and restore safely',async()=>{
  const f=await setup(), snapshot=await f.client.snapshot()
  const saved=await f.store.saveDocument('contact',{value:{...DEFAULT_CONTACT,city:'Teststad'},revision:snapshot.files.get('content/contact.json')})
  await assert.rejects(f.store.saveDocument('contact',{value:DEFAULT_CONTACT,revision:snapshot.files.get('content/contact.json')}),error=>error.status===409)
  const history=await f.store.history('content/contact.json')
  const comparison=await f.store.historyVersion('content/contact.json',history.at(-1).commit,await f.client.snapshot())
  assert.equal(comparison.current.city,'Teststad')
  assert.equal(comparison.value.city,DEFAULT_CONTACT.city)
  assert.equal(comparison.revision,saved.revision)
  await f.store.restoreDocument('contact',history.at(-1).commit,saved.revision)
  assert.equal(f.value('content/contact.json').city,DEFAULT_CONTACT.city)
  f.state.setFile(`bottles/${id}.json`,{...row(id),name:'Direct Git edit'})
  await assert.rejects(f.store.list(await f.client.snapshot()),error=>error.status===409)
})
test('one-time revision index migration leaves every bottle blob untouched and refuses stale checkouts',async()=>{
  const f=await setup(), snapshot=await f.client.snapshot(), rows=await f.store.list(snapshot)
  f.state.setFile('catalogue.json',{schemaVersion:1,items:rows.map(({revision,...row})=>row)})
  const head=f.state.head, before=new Map(f.files())
  const local={head:()=>head,list:async()=>rows,validate:()=>{},git:()=>''}
  await syncBetaIndex(f.client,local)
  assert.equal((await f.store.list(await f.client.snapshot())).length,2)
  for(const [path,revision] of before) if(path!=='catalogue.json') assert.equal(f.files().get(path),revision)
  await assert.rejects(syncBetaIndex(f.client,local),/match remote main/)
})
test('editorial validation and immutable media reject unsafe content and wrong signatures',async()=>{
  const f=await setup(), item={id:'article',title:'Åäö',date:'2026-12-01',content:'<p>Text</p><script>bad()</script>',thumbnail:''}
  const clean=await documentValue('news',{items:[item]},sanitizeRichTextHtml)
  assert.equal(clean.items[0].content,'<p>Text</p>')
  await assert.rejects(documentValue('news',{items:[{...item,date:'2026-02-31'}]},sanitizeRichTextHtml),error=>error.status===400)
  await assert.rejects(f.store.saveMedia(new Uint8Array([1,2,3]),'image/png'),error=>error.status===415)
  const bytes=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z5fsAAAAASUVORK5CYII=','base64'))
  const media=await f.store.saveMedia(bytes,'image/png'), before=f.state.head
  assert.match(media.url,/^\/_cms\/media\/[a-f0-9]{64}\.png$/)
  await f.store.saveMedia(bytes,'image/png'); assert.equal(f.state.head,before)
})

const pair=await generateKeyPair('RS256'), jwk=await exportJWK(pair.publicKey)
jwk.kid='test-key'; jwk.alg='RS256'
const resolver=createLocalJWKSet({keys:[jwk]})
const env={TEAM_DOMAIN:'https://august-bistro.cloudflareaccess.com',ACCESS_AUD:'beta-app',BETA_ADMIN_EMAIL:'owner@example.test',BETA_ORIGIN:'https://beta.example.test',CMS_SESSION_SECRET:'test-only-session-secret-32-characters-minimum'}
async function token(overrides={}) {
  return new SignJWT({email:env.BETA_ADMIN_EMAIL,...overrides}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).setSubject('owner-id').setIssuer(overrides.iss||env.TEAM_DOMAIN).setAudience(overrides.aud||env.ACCESS_AUD).setIssuedAt().setExpirationTime(overrides.exp||'1h').sign(pair.privateKey)
}
test('real signed Access tokens enforce issuer/audience/expiry/email and never trust identity headers',async()=>{
  const req=value=>new Request(env.BETA_ORIGIN,{headers:{'Cf-Access-Jwt-Assertion':value,'Cf-Access-Authenticated-User-Email':env.BETA_ADMIN_EMAIL}})
  assert.equal((await authenticate(req(await token()),env,resolver)).email,env.BETA_ADMIN_EMAIL)
  for(const value of ['forged',await token({aud:'other-app'}),await token({iss:'https://other.cloudflareaccess.com'}),await token({email:'other@example.test'}),await token({exp:1})]) await assert.rejects(authenticate(req(value),env,resolver),error=>error.status===403)
})
test('HTTP session/CSRF/origin enforcement protects every CMS write; assets require Access but no GitHub',async()=>{
  const f=await setup(), jwt=await token()
  const app=createWorker({auth:(request,config)=>authenticate(request,config,resolver),gitFactory:()=>f.client,storeFactory:()=>f.store})
  const config={...env,ASSETS:{fetch:async()=>new Response('<h1>Static page</h1>')}}
  const call=(path,options={})=>app.fetch(new Request(env.BETA_ORIGIN+path,{...options,headers:{'Cf-Access-Jwt-Assertion':jwt,...options.headers}}),config)
  assert.equal((await app.fetch(new Request(env.BETA_ORIGIN),config)).status,403)
  const staticResponse=await call('/'); assert.equal(staticResponse.status,200); assert.match(staticResponse.headers.get('X-Robots-Tag'),/noindex/)
  const offline=createWorker({auth:(request,config)=>authenticate(request,config,resolver),gitFactory:()=>{throw Error('GitHub unavailable')}})
  assert.equal((await offline.fetch(new Request(env.BETA_ORIGIN,{headers:{'Cf-Access-Jwt-Assertion':jwt}}),config)).status,200)
  assert.equal((await call('/_cms/items')).status,401)
  assert.equal((await call('/_cms/session',{method:'POST',headers:{Origin:'https://evil.test','Content-Type':'application/json'},body:'{}'})).status,403)
  const session=await call('/_cms/session',{method:'POST',headers:{Origin:env.BETA_ORIGIN,'Content-Type':'application/json'},body:'{}'})
  assert.equal(session.status,200)
  const cookie=session.headers.get('Set-Cookie').split(';')[0],{csrfToken}=await session.json()
  assert.match(session.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Strict/)
  const headers={Cookie:cookie,Origin:env.BETA_ORIGIN,'Content-Type':'application/json','X-CMS-CSRF':csrfToken}
  assert.equal((await call('/_cms/items',{headers})).status,200)
  assert.equal((await call('/_cms/content/contact',{method:'PUT',headers:{...headers,'X-CMS-CSRF':'bad'},body:'{}'})).status,403)
  const current=await f.client.readJson(await f.client.snapshot(),'content/contact.json')
  assert.equal((await call('/_cms/content/contact',{method:'PUT',headers,body:JSON.stringify({value:{...DEFAULT_CONTACT,city:'Beta'},revision:current.revision})})).status,200)
  const history=await (await call('/_cms/content/contact/history',{headers})).json()
  const versionPath='/_cms/content/contact/history?version='+history.at(-1).commit
  assert.equal((await call(versionPath)).status,401)
  const comparison=await call(versionPath,{headers})
  assert.equal(comparison.status,200)
  const version=await comparison.json()
  assert.equal(version.current.city,'Beta')
  assert.equal(version.value.city,DEFAULT_CONTACT.city)
  assert.equal((await call('/_cms/session',{method:'DELETE',headers})).status,200)
})
test('publication pins one request and waits for the serving Worker while new edits remain pending',async()=>{
  const f=await setup('dashboard-test'), snapshot=await f.client.snapshot(), original=await fingerprint(snapshot)
  const publisher=new HostedPublisher(f.client,{PUBLISHED_CONTENT_FINGERPRINT:original,PUBLISHED_CONTENT_COMMIT:snapshot.commit})
  assert.equal((await publisher.publish()).pending,false)
  assert.equal(f.calls.filter(call=>call.path.endsWith('/dispatches')).length,0)
  f.state.setFile('content/hours.json',{line1:'Ny text'})
  assert.equal((await publisher.status()).pendingCount,1)
  const [pending, duplicate]=await Promise.all([publisher.publish(), publisher.publish()])
  const request=f.value('publication/request.json')
  assert.equal(pending.running,true)
  assert.equal(duplicate.requestedCommit,pending.requestedCommit)
  assert.equal(f.calls.filter(call=>call.path.endsWith('/dispatches')).length,1)
  assert.notEqual(request.fingerprint,original)
  assert.notEqual(request.contentCommit,snapshot.commit)
  assert.equal(f.calls.find(call=>call.path.endsWith('/dispatches')).body.inputs.content_commit,request.contentCommit)
  f.state.runs=[{display_title:'Publish beta '+request.id,status:'in_progress',conclusion:null}]
  assert.equal((await publisher.status()).running,true)
  f.state.setFile('content/hours.json',{line1:'Nyare text'})
  assert.equal((await publisher.status()).changesAfterRequest,true)
  f.state.runs=[{display_title:'Publish beta '+request.id,status:'completed',conclusion:'success',updated_at:new Date().toISOString()}]
  const completed=await publisher.status()
  assert.equal(completed.running,true)
  assert.equal(completed.lastError,null)
  f.state.runs[0].updated_at='2000-01-01T00:00:00.000Z'
  assert.match((await publisher.status()).lastError,/kunde inte bekräftas/)
  f.state.runs=[{display_title:'Publish beta '+request.id,status:'completed',conclusion:'failure'}]
  assert.match((await publisher.status()).lastError,/Publiceringen misslyckades/)
  const after=new HostedPublisher(f.client,{PUBLISHED_CONTENT_FINGERPRINT:request.fingerprint,PUBLISHED_CONTENT_COMMIT:request.contentCommit})
  const calls=f.calls.length, visible=await after.status()
  assert.equal(visible.pending,true)
  assert.equal(visible.pendingCount,1)
  assert.equal(visible.running,false)
  assert.equal(visible.publishedCommit,request.contentCommit)
  assert.equal(f.calls.slice(calls).some(call=>call.path.includes('/runs?')),false)
  f.state.setFile('content/news.json',{items:[{id:'revision',title:'Nyhet'}]})
  await f.store.remove(id,(await f.store.list(await f.client.snapshot())).find(row=>row.id===id).revision)
  assert.equal((await after.status()).pendingCount,3)
  assert.equal((await after.status()).pendingCount,3)
  assert.equal(f.calls.slice(calls).filter(call=>call.path==='/git/commits/'+request.contentCommit).length,1)

  const regular=await setup()
  await assert.rejects(new HostedPublisher(regular.client,{}).publish(),error=>error.status===409)
})

test('publication counts individual removals, additions and edits across CMS collections', async () => {
  const f = await setup('dashboard-test')
  const entry = id => ({ id, title: id, date: '2026-12-01', excerpt: '', thumbnail: '' })
  const news = ['news-a', 'news-b', 'news-c'].map(key => ({ ...entry(key), content: '' }))
  const tastings = ['tasting-a', 'tasting-b'].map(key => ({ ...entry(key), details: '', time: '', price: '', spots: '' }))
  const dishes = ['dish-a', 'dish-b', 'dish-c'].map(key => ({ id: key, name: key, price: '100 kr' }))
  const section = { id: 'mains', title: 'Varmrätter' }
  f.state.setFile('content/news.json', { items: news })
  f.state.setFile('content/tastings.json', { items: tastings })
  f.state.setFile('content/menu.json', { sections: [{ ...section, items: dishes }] })
  const published = await f.client.snapshot()
  const publisher = new HostedPublisher(f.client, {
    PUBLISHED_CONTENT_FINGERPRINT: await fingerprint(published), PUBLISHED_CONTENT_COMMIT: published.commit,
  })
  assert.equal((await publisher.status()).pending, false)

  const save = (key, items, revision = published.files.get(`content/${key}.json`)) =>
    f.store.saveDocument(key, { value: { items }, revision })
  const firstRemoval = await save('news', news.slice(1))
  assert.equal((await publisher.status()).pendingCount, 1)
  await save('news', news.slice(2), firstRemoval.revision)
  assert.equal((await publisher.status()).pendingCount, 2)

  await save('tastings', [{ ...tastings[1], title: 'Updated tasting' }, { ...tastings[0], id: 'tasting-c' }])
  const [bottle] = await f.store.list(await f.client.snapshot())
  await f.store.remove(bottle.id, bottle.revision)
  f.state.setFile('content/hours.json', { line1: 'Nya öppettider' })
  f.state.setFile('content/menu.json', { sections: [{ ...section, items: dishes.slice(2) }] })
  const status = await publisher.status()
  assert.equal(status.pending, true)
  assert.equal(status.pendingCount, 9)
})


test('the isolated dashboard starts empty and can save, publish and delete its last bottle', async () => {
  const branch = 'dashboard-test', f = fixture(branch)
  f.state.setFile('catalogue.json', { schemaVersion: 2, items: [] })
  f.state.setFile('deleted.json', { items: [] })
  f.state.setFile('content/menu.json', { sections: [] })
  const store = new HostedStore(f.client)
  assert.deepEqual(await store.list(await f.client.snapshot()), [])
  const bottle = await store.save(id, { item: row(id), revision: null })
  assert.equal((await store.list(await f.client.snapshot())).length, 1)
  await store.remove(id, bottle.revision)
  assert.deepEqual(await store.list(await f.client.snapshot()), [])

  const menuPath = 'content/menu.json'
  const original = await f.client.readJson(await f.client.snapshot(), menuPath)
  const menu = await store.saveDocument('menu', {
    value: { sections: [{ id: 'mains', title: 'Varmrätter', items: [] }] },
    revision: original.revision,
  })
  await store.saveDocument('menu', { value: { sections: [] }, revision: menu.revision })
  await new HostedPublisher(f.client, {}).publish()
  const dispatch = f.calls.find(call => call.path.endsWith('/dispatches'))
  assert.equal(dispatch.body.ref, branch)
  const refUpdates = f.calls.filter(call => call.path === '/graphql')
  assert.ok(refUpdates.length > 0)
  assert.ok(refUpdates.every(call => call.body.variables.input.branch.branchName === branch))
})

test('publication pauses writes in other sessions and editing resumes after the publish attempt', async () => {
  const f = await setup('dashboard-test'), jwt = await token()
  const original = await f.client.snapshot()
  const config = {
    ...env, BETA_CONTENT_BRANCH: 'dashboard-test',
    PUBLISHED_CONTENT_FINGERPRINT: await fingerprint(original), PUBLISHED_CONTENT_COMMIT: original.commit,
  }
  const app = createWorker({ auth: (request, config) => authenticate(request, config, resolver), gitFactory: () => f.client })
  const commonHeaders = { Origin: env.BETA_ORIGIN, 'Content-Type': 'application/json', 'Cf-Access-Jwt-Assertion': jwt }
  const send = (method, path, session = {}, data) => app.fetch(new Request(env.BETA_ORIGIN + '/_cms' + path, {
    method, headers: { ...commonHeaders, ...session }, body: data === undefined ? undefined : JSON.stringify(data),
  }), config)
  const openSession = async () => {
    const response = await send('POST', '/session', {}, {})
    assert.equal(response.status, 200)
    const { csrfToken } = await response.json()
    return { Cookie: response.headers.get('Set-Cookie').split(';')[0], 'X-CMS-CSRF': csrfToken }
  }
  const publisherSession = await openSession(), otherSession = await openSession()
  const current = await f.client.readJson(original, 'content/contact.json')
  const change = { value: { ...current.value, city: 'Ändrat i andra fliken' }, revision: current.revision }
  f.state.setFile('content/hours.json', { line1: 'Sparat innan publicering' })
  assert.equal((await send('POST', '/publish', publisherSession, {})).status, 202)
  const request = f.value('publication/request.json'), reservedHead = f.state.head
  assert.equal((await send('PUT', '/content/contact', otherSession, change)).status, 423)
  assert.equal((await send('GET', '/items', otherSession)).status, 200)
  f.state.runs = [{ display_title: 'Publish beta ' + request.id, status: 'completed', conclusion: 'success', updated_at: new Date().toISOString() }]
  assert.equal((await send('PUT', '/content/contact', otherSession, change)).status, 423)
  assert.equal(f.state.head, reservedHead)
  Object.assign(config, { PUBLISHED_CONTENT_FINGERPRINT: request.fingerprint, PUBLISHED_CONTENT_COMMIT: request.contentCommit })
  assert.equal((await send('PUT', '/content/contact', otherSession, change)).status, 200)

  assert.equal((await send('POST', '/publish', publisherSession, {})).status, 202)
  const retry = f.value('publication/request.json')
  f.state.runs = [{ display_title: 'Publish beta ' + retry.id, status: 'completed', conclusion: 'failure' }]
  const currentRows = await f.store.list(await f.client.snapshot())
  const target = currentRows.find(item => item.id === id)
  const deletionHeaders = { ...otherSession, 'If-Match': target.revision }
  assert.equal((await send('DELETE', '/items/' + id, deletionHeaders)).status, 200)
})

test('an edit racing with the publication commit rechecks the publication lock', async () => {
  const f = await setup('dashboard-test')
  const original = await f.client.snapshot()
  const publisher = new HostedPublisher(f.client, { PUBLISHED_CONTENT_FINGERPRINT: await fingerprint(original) })
  f.state.setFile('content/hours.json', { line1: 'Ändrade öppettider' })
  const toPublish = await f.client.snapshot()
  const reservedFingerprint = await fingerprint(toPublish)
  const store = new HostedStore(f.client, { assertEditable: snapshot => publisher.assertEditable(snapshot) })
  f.state.race = () => f.state.setFile('publication/request.json', {
    id: '00000000-0000-4000-8000-000000000001', contentCommit: toPublish.commit,
    fingerprint: reservedFingerprint, requestedAt: new Date().toISOString(),
  })
  const target = (await f.store.list(toPublish)).find(item => item.id === id)
  await assert.rejects(store.save(id, {
    item: { ...target, name: 'Får sparas efter publiceringen' }, revision: target.revision,
  }), error => error.status === 423)
  assert.equal(f.value('bottles/' + id + '.json').name, target.name)
  assert.equal(f.value('publication/request.json').contentCommit, toPublish.commit)
})
