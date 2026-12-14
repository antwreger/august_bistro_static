import {randomUUID as uuid} from 'node:crypto'
import {account,totp,sql,ok,anon,denied,rpc,review,save,change,publicRows,http} from './local.mjs'
const origin = 'http://127.0.0.1:58430'
ok(sql('select not exists(select from auth.users) and not exists(select from august.drafts) and not exists(select from august.categories)')==='t','empty disposable database')
const cat = uuid()
sql("insert into august.categories values ('"+cat+"','whiskey','Whisky',1),('"+uuid()+"','rum','Rom',2)")
const a = await account(true), other = await account(false)
const id = uuid()
const item = {category:'whiskey',name:'Test',price_text:'42',metadata:{lagerantal:3,fat:null},is_active:true}
const first = save('hours','hours',{lines:['Test']})
for (const token of [anon,a.low,other.token]) {
  ok(denied(await rpc(token,'commit',first)) && denied(await rpc(token,'versions',{p_kind:'bottle'})),'private operations denied')
}
ok(denied(await change(first,a.token)),'staging endpoint disabled')
let cookie='', csrf=''
async function call(path,method='GET',data,status=200,extra={}) {
  const blob = Buffer.isBuffer(data)
  const r = await fetch(origin+'/_cms'+path,{method,headers:{origin,cookie,'X-CMS-CSRF':csrf,'X-CMS-Operation':uuid(),
    'Content-Type':blob?'image/png':'application/json',...extra},body:blob?data:JSON.stringify(data)})
  const result = await r.json()
  if(r.status !== status) throw Error(path+' HTTP '+r.status+' '+(result.error||''))
  if(result.csrfToken) {
    csrf=result.csrfToken
    cookie=r.headers.get('set-cookie').split(';')[0]
  }
  return result
}
await call('/items','GET',undefined,401)
await call('/session','POST',{...a.login,code:totp(a.secret)})
ok(cookie && csrf,'password and TOTP login')
const path='/items/'+id
await call(path,'PUT',{item,revision:null},403,{'X-CMS-CSRF':''})
await call(path,'PUT',{item,revision:null},403,{origin:'https://example.invalid'})
await call('/publish','POST',{},404)
ok(!(await publicRows()).length,'CSRF and wrong origin denied, no publish endpoint')
const op = uuid()
const row = await call(path,'PUT',{item,revision:null},200,{'X-CMS-Operation':op})
const pub = async id => (await publicRows()).find(r=>r.id===id)?.body
ok(row.revision==='1' && (await pub(id)).name==='Test' && !('lagerantal' in (await pub(id)).metadata),'immediate public projection without stock')
ok((await call('/operations/'+op)).state==='confirmed','recover confirmed write')
const cancelled = uuid()
await call('/operations/'+cancelled+'/cancel','POST',{})
await call(path,'PUT',{item,revision:'1'},409,{'X-CMS-Operation':cancelled})
await call(path,'PUT',{item:{...item,name:'Ny'},revision:'1'})
await call(path,'PUT',{item,revision:'1'},409)
ok((await pub(id)).name==='Ny','cancelled and stale operations cannot overwrite')
const history = await call(path+'/history')
const previous = await call(path+'/history?version='+history[1].commit)
await call(path+'/restore','POST',{commit:history[1].commit,revision:previous.revision})
ok(previous.value.name==='Test' && (await pub(id)).name==='Test','compare and restore one bottle')
await call(path,'DELETE',undefined,409,{'If-Match':'3'})
ok(!!await pub(id),'cannot empty catalogue')
const articles = [{id:'001',title:'Artikel',excerpt:'',content:'<p>Text</p>',date:'2026-12-14'}]
const docs = {
  hours:{line1:'Måndag',line2:'Tisdag',extraLines:['Onsdag']},
  contact:{street:'A',postalCode:'123 45',city:'Test',telephone:'+46700000000',phoneDisplay:'070',email:'test@example.invalid'},
  menu:{sections:[{id:'a',title:'Meny',items:[{id:'b',name:'Rätt',price:'12',ingredients:'',addons:['Tillval']}]}]},
  news:{items:articles},
  tastings:{items:[{id:'t',title:'Provning',date:'2026-12-14',time:'19:00',spots:4,price:200,excerpt:'',details:'<p>Text</p>',thumbnail:''}]},
}
async function put(name,value) {
  const path = '/content/'+name
  const {revision} = await call(path)
  return call(path,'PUT',{revision,value})
}
for(const [key,value] of Object.entries(docs)) {
  const saved = await put(key,value)
  ok(saved.revision===(await call('/revisions')).revisions[key] && !!await pub(value.items?.[0]?.id || key),key+' published individually')
}
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
await call('/media','POST',image.subarray(0,40),415)
const {url} = await call('/media','POST',image)
ok((await call('/media','POST',image)).url === url,'reject truncated images and reuse identical upload')
const media='/storage/v1/object/august-private/'+url.split('/').pop()
ok((await http(media)).status!==200 && (await http(media,a.token)).status!==200,'unpublished image private')
ok((await http('/storage/v1/object/august-private/'+'a'.repeat(64)+'.png',a.token,image)).status>=400,'direct editor uploads denied')
const preview=await fetch(origin+url,{headers:{cookie}})
ok(preview.ok && preview.headers.get('content-type')==='image/png','editor preview via CMS')
const second={...articles[0],id:'002',content:'<p><img src="'+url+'"></p>'}
const both=await put('news',{items:[second,...articles]})
ok((await http(media)).status===200,'referenced inline image public')
await call('/content/news','PUT',{revision:both.revision,value:{items:[]}},400)
await put('news',{items:both.value.items.filter(r=>r.id==='002')})
const older=(await call('/content/news/history')).find(h=>h.commit==='001:1')
const version=await call('/content/news/history?version='+older.commit)
await call('/content/news/restore','POST',{commit:older.commit,revision:version.revision})
ok((await pub('001')).title==='Artikel' && !!await pub('002'),'restore exact article, preserve neighbour, reject batch')
const ids=Array.from({length:7},uuid)
for(const key of ids) await call('/items/'+key,'PUT',{item,revision:null})
for(const key of ids.slice(0,2)) await call('/items/'+key,'DELETE',undefined,200,{'If-Match':'1'})
const headers={'If-Match':'1','X-CMS-Operation':uuid()}
const third='/items/'+ids[2]
const warning=await call(third,'DELETE',undefined,409,headers)
ok(warning.challenge && !!await pub(ids[2]),'loss guard rolls back before confirmation')
await call(third,'DELETE',{ack:warning.challenge},200,headers)
const removed=(await call('/items/deleted')).find(r=>r.id===ids[2])
await call(third+'/restore','POST',{commit:removed.restoreCommit,revision:null})
ok(!!await pub(ids[2]) && !(await pub(ids[1])),'restore one deleted bottle')
ok((await review(a.token)).rows.every(r=>!r.dirty),'no pending global publication')
const update = save('hours','hours',{lines:['Test']},1)
sql("alter table public.august_published add constraint abort_test check(kind<>'hours' or body->'lines'->>0<>'Test') not valid")
try {
  const err = await rpc(a.token,'commit',update)
  ok(err.value.code==='23514' && (await pub('hours')).lines[0]==='Måndag' &&
    !(await rpc(a.token,'receipt',{p_op:update.p_op})).value &&
    (await rpc(a.token,'versions',{p_kind:'hours'})).value.length===1,'projection failure rolls back history and receipt')
} finally { sql('alter table public.august_published drop constraint abort_test') }
const edits = [update,{...update,p_op:uuid()}]
const race = await Promise.all(edits.map(change=>rpc(a.token,'commit',change)))
ok(race.filter(r=>r.status===200).length===1 && race.some(r=>r.status===409),'single winner for same version')
const win = edits[race.findIndex(r=>r.status===200)]
ok((await rpc(a.token,'commit',win)).value.revision===2,'idempotent retry')
await call('/session','DELETE')
await call('/items','GET',undefined,403)
ok(true,'logout invalidates session')
