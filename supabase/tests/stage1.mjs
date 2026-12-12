import assert from 'node:assert/strict'
import {randomUUID as uuid,createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import { run,docker,db,sql,count,ok,base,admin,anon,http,requireOK,rpc,review,save,pub,change,publicRows,denied,creds,account } from './local.mjs'
ok(sql('select not exists(select from auth.users) and not exists(select from august.drafts) and not exists(select from august.categories) and not exists(select from storage.objects) and not exists(select from public.august_published)')==='t','empty disposable test database')
const signup=await http('/auth/v1/signup',anon,creds())
ok([403,422].includes(signup.status) && signup.value.error_code==='signup_disabled','self-registration disabled')
const a=await account(true), b=await account(true), stranger=await account(false)
const A=a.token,B=b.token
ok((await review(A)).rows.length===0 && (await review(B)).draft===0,'real password login and TOTP for two editors')
const ids=Array.from({length:186},uuid)
const [first,second]=ids
const cats=[uuid(),uuid(),uuid()]
sql("insert into august.categories values ('"+cats[0]+"','whiskey','Whisky',1),('"+cats[1]+"','rum','Rom',2),('"+cats[2]+"','gin','Gin',3)")
const bottle=(n,change={})=>({category_id:cats[n<163?0:n<185?1:2],name:'Testflaska '+n,price_text:'39',sort_order:n,
  is_active:true,metadata:{lagerantal:'PRIVATE-STOCK',alder:'12',fat:null},description:null,...change})
const make=save('bottle',first,bottle(0))
for(const [role,t] of [['anonymous',anon],['AAL1',a.low],['non-editor with editor metadata',stranger.token]]) {
  for(const [name,args] of [['review',{}],['loss_review',{}],['change',make],['change',pub(0)],['receipt',{p_op:make.p_op}],['history',{p_kind:'bottle',p_id:first}]])
    assert(denied(await rpc(t,name,args)),role+' '+name)
  ok(true,role+' cannot view drafts, mutate, publish, inspect receipts or history')
}
ok(denied(await rpc(A.slice(0,-8)+'aaaaaaaa','review')),'invalid token denied')
const exposure=sql(`select count(*) from pg_class c join pg_namespace n on c.relnamespace=n.oid
 where relkind='r' and (nspname='august' or (nspname='public' and relname='august_published')
 or (nspname='storage' and relname='objects')) and relrowsecurity`)
ok(exposure==='9' && sql("select not rolbypassrls and not rolcanlogin from pg_roles where rolname='august_writer'")==='t','RLS on seven private tables, projection and storage, restricted RPC owner')
for (const role of ['anon','authenticated']) {
  ok(sql(`select not exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='august' and c.relkind='r' and has_table_privilege('${role}',c.oid,'select,insert,update,delete,truncate'))
    and not has_schema_privilege('${role}','august','USAGE') and not pg_has_role('${role}','august_writer','MEMBER')`)==='t',role+' has no private SQL privileges or writer role')
}
for(const t of [anon,stranger.token,A]) {
  const hidden=await http('/rest/v1/drafts',t,undefined,'GET',{'accept-profile':'august'})
  assert([404,406].includes(hidden.status))
  for(const method of ['POST','PATCH','DELETE']) {
    const url='/rest/v1/august_published'+(method==='POST'?'':'?id=eq.'+first)
    assert(denied(await http(url,t,method==='DELETE'?undefined:{id:first,kind:'bottle',body:{}},method)))
  }
}
ok(true,'private schema unavailable and direct projection writes denied via HTTP')
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const img=createHash('sha256').update(png).digest('hex')+'.png'
const bucket='/storage/v1/object/august-private/'
requireOK(await http(bucket+img,admin,png))
for(const t of [anon,A,stranger.token]) {
  const read=await http(bucket+img,t)
  const write=await http(bucket+uuid()+'.png',t,png)
  assert([400,401,403,404].includes(read.status) && [400,401,403].includes(write.status))
}
ok((await http(bucket.replace('/object/','/object/public/')+img)).status>=400,'private Storage blocks direct downloads and uploads including editors')
requireOK(await change(make,A))
for(let n=1;n<186;n++)requireOK(await change(save('bottle',ids[n],bottle(n)),A))
const rows=async()=> (await review(A)).rows
ok((await rows()).length===186 && (await publicRows()).length===0,'186 synthetic bottles saved without public exposure')
const hours={lines:['Torsdag 17–21','Lördag stängt']}
const dish={id:'dish',name:'Test',price:'12 kr',ingredients:'Potatis'}
const menu={sections:[{id:'one',title:'Varmt',items:[dish]}]}
const news={title:'Test',date:'2026-12-01',excerpt:'Notis',content:'<p>Text</p>',thumbnail:img}
const tasting={title:'Prov',date:'2027-01-21',time:'19:30',price:400,spots:10,excerpt:'Intro',details:'<strong>Text</strong>'}
const contact={street:'Testgatan 1',city:'Teststad',postalCode:'123 45',telephone:'+4612345678',phoneDisplay:'0123 45678',email:'test@example.invalid'}
for(const [kind,v] of Object.entries({hours,contact,menu,news,tasting}))requireOK(await change(save(kind,kind,v),B))
const publishedDraft=(await review(A)).draft
const invalid=[
  {...make,p_id:uuid(),p_body:[]},save('bottle',uuid(),bottle(2,{category_id:uuid()})),
  save('bottle',uuid(),bottle(1,{price_text:'-1'})),save('bottle',uuid(),bottle(3,{metadata:{secret:'x'}})),
  save('bottle',uuid(),bottle(3,{metadata:{fat:{x:1}}})),save('bottle',uuid(),bottle(4,{name:'<img>'})),
  save('hours','hours',{lines:[]},1),save('menu','menu',{sections:[]},1),
  save('menu','menu',{sections:[{...menu.sections[0],items:[dish,dish]}]},1),
  save('contact','contact',{...contact,email:'error'},1),save('news','news',{...news,content:'<p onclick="x">Test</p>'},1),
  save('news','news',{...news,thumbnail:'a'.repeat(64)+'.jpg'},1),save('news','news',{...news,thumbnail:'https://example.invalid'},1),
  save('tasting','tasting',{...tasting,date:'2027-02-29'},1),save('tasting','tasting',{...tasting,spots:-1},1),
  save('tasting','tasting',{...tasting,time:'24:10'},1),{...make,p_action:'replace',p_id:null}]
for(const [i,d] of invalid.entries()) {
  const r=await change({...d,p_op:uuid()},A)
  assert([400,409].includes(r.status),'invalid '+i+' '+r.status)
}
ok((await review(A)).draft===publishedDraft,'17 invalid changes rejected without revision changes')
const publish=pub(publishedDraft)
requireOK(await change(publish,A))
const live=await publicRows()
ok(live.length===190 && live.filter(x=>x.kind==='bottle').length===185 &&
  !JSON.stringify(live).match(/PRIVATE-STOCK|lagerantal|is_active|revision/) && !live.find(x=>x.id===ids[185]),
  'atomic public projection excludes gin, stock, internal fields')
for(const [kind,v] of Object.entries({hours,contact,menu,news,tasting}))assert.deepEqual(live.find(x=>x.kind===kind).body,v)
ok(true,'all five editorial content types round-trip')
const other=async()=>JSON.stringify((await rows()).filter(x=>x.id!==first))
const old=await other()
const edit=save('bottle',first,bottle(0,{name:'Private draft'}),1)
const saved=requireOK(await change(edit,A))
assert.deepEqual(requireOK(await change(edit,A)),saved)
assert.deepEqual(requireOK(await rpc(A,'receipt',{p_op:edit.p_op})),saved)
ok(!requireOK(await rpc(B,'receipt',{p_op:edit.p_op})) && (await change({...edit,p_body:bottle(1)},A)).status===409,
  'lost response safe, receipt bound to user and exact payload')
ok(await other()===old && JSON.stringify(await publicRows())===JSON.stringify(live),'edit affects one draft only and leaves public HTML input unchanged')
const mutate=(p_action,p_expected,p_restore)=>({p_op:uuid(),p_action,p_expected,p_kind:'bottle',p_id:first,p_restore})
requireOK(await change(mutate('delete',2),B))
ok(await other()===old && (await rows()).find(x=>x.id===first).deleted,'individual soft delete leaves all other rows intact')
requireOK(await change(mutate('restore',3,1),B))
ok(await other()===old && (await change({...edit,p_op:uuid()},A)).status===409,'restore to original content creates new revision and rejects ABA')
const versions=requireOK(await rpc(A,'history',{p_kind:'bottle',p_id:first}))
ok(versions.length===4 && versions[0].revision===4 && versions[1].deleted,'append-only revisions include removal and restoration')
const beforeRace=(await review(A)).draft
const race=await Promise.all([change(save('bottle',first,bottle(1),4),A),change(save('bottle',first,bottle(2),4),B)])
ok(race.map(r=>r.status).sort().join()==='200,409' && (await review(A)).draft===beforeRace+1,'same revision race has one winner')
const pair=await Promise.all([change(save('bottle',first,bottle(0,{is_active:false}),5),A),change(save('bottle',second,bottle(1,{name:'Changed'}),1),B)])
ok(pair.every(x=>x.status===200),'concurrent edits of distinct IDs both succeed')
ok((await change(pub(beforeRace),A)).status===409,'stale publication rejected')
const again=pub((await review(A)).draft)
ok((await change(again,A)).value.message==='confirm_removed_ids' &&
   (await change({...again,p_removed:[second]},A)).value.message==='confirm_removed_ids',
   'publication requires exact IDs for removed bottles')
again.p_removed=[first]
const retry=await Promise.all([change(again,A),change(again,A)])
assert.deepEqual(requireOK(retry[0]),requireOK(retry[1]))
ok(!(await publicRows()).some(x=>x.id===first),'duplicate publication returns one receipt and hides inactive bottle')

// Fail the last write after the first one was executed. No partial version or success receipt may survive.
const stagedNews={...news,title:'Only after commit'}
requireOK(await change(save('hours','hours',{lines:['Nytt']},1),A))
requireOK(await change(save('news','news',stagedNews,1),B))
const attempt=pub((await review(B)).draft)
const oldPublic=JSON.stringify(await publicRows())
sql("alter table public.august_published add constraint test_abort check (kind<>'news' or body->>'title'<>'Only after commit') not valid")
try {
  const failed=await change(attempt,A)
  ok(failed.value.code==='23514' && oldPublic===JSON.stringify(await publicRows()) &&
     !requireOK(await rpc(A,'receipt',{p_op:attempt.p_op})) && (await rows()).filter(x=>x.dirty).length===2,
     'failure on second write rolls back public rows, receipts and dirty flags')
} finally {sql('alter table public.august_published drop constraint test_abort')}
// Hold the transaction open between two changes so a second HTTP reader can observe it.
sql(`create function august.test_pause() returns trigger language plpgsql as $$
  begin perform pg_sleep(0.7); return new; end $$;
  create trigger test_pause before update on public.august_published
  for each row when (new.kind='news') execute function august.test_pause();`)
try {
  const writing=change(attempt,A)
  let paused=false
  for(let n=0;n<10 && !paused;n++) {
    await wait(25)
    paused=sql("select exists(select from pg_stat_activity where wait_event='PgSleep' and query like '%august_change%')")==='t'
  }
  const during=await publicRows()
  requireOK(await writing)
  ok(paused && JSON.stringify(during)===oldPublic,'concurrent reader sees only old version until commit')
} finally {sql('drop trigger test_pause on public.august_published; drop function august.test_pause()')}
const after=await publicRows()
ok(after.find(x=>x.kind==='news').body.title===stagedNews.title &&
   after.find(x=>x.kind==='hours').body.lines[0]==='Nytt','same operation can retry after rollback')
requireOK(await change(mutate('restore',6,1),A))
const commit=pub((await review(B)).draft)
const later=save('bottle',second,bottle(1,{name:'Not reviewed'}),2)
const [published,changed]=await Promise.all([change(commit,A),change(later,B)])
ok([200,409].includes(published.status) && changed.status===200 &&
   !(await publicRows()).some(x=>x.body.name==='Not reviewed') && (await rows()).find(x=>x.id===second).dirty,
   'racing save is never accidentally published')
sql("update august.editors set active=false where id='"+b.id+"'")
ok(denied(await rpc(B,'review')) && denied(await change(pub((await review(A)).draft),B)),'disabled editor blocked with existing signed token')
// Category shrinkage must be visible even when replacements mask the net drop.
const inspectLoss=async()=>requireOK(await rpc(A,'loss_review'))
const changeSelection=async (chosen,values)=>{
  const current=await rows()
  for(const id of chosen) {
    const row=current.find(x=>x.id===id)
    requireOK(await change(save('bottle',id,{...row.body,...values},row.revision),A))
  }
}
const disappearing=ids.slice(4,10).sort()
await changeSelection(disappearing,{is_active:false})
const loss=await inspectLoss()
const drop={...pub(loss.draft),p_removed:disappearing}
ok((await change(drop,A)).value.message==='review_category_losses' &&
   (await change({...drop,p_confirm:{}},A)).status===409 && loss.confirmation.whiskey.leaving.length===6,
   'six losses require exact extra confirmation')
requireOK(await change({...drop,p_confirm:loss.confirmation},A))
ok(!(await publicRows()).some(x=>disappearing.includes(x.id)),'legitimate confirmed reduction succeeds')
await changeSelection(disappearing,{is_active:true})
requireOK(await change(pub((await review(A)).draft),A))
const moved=ids.slice(163,168)
await changeSelection(moved,{category_id:cats[0]})
const move=await inspectLoss()
ok(move.confirmation.rum.leaving.length===5 && (await change(pub(move.draft),A)).value.message==='review_category_losses',
   'category move over 20 percent detected with unchanged total')
await changeSelection(moved,{category_id:cats[1]})
const cancel=await inspectLoss()
ok(!cancel.confirmation && (await change({...pub(move.draft),p_confirm:move.confirmation},A)).status===409,
   'stale loss review rejected after correction')
requireOK(await change(pub(cancel.draft),A))
ok((await http(bucket+img,anon)).status===200,'published image readable with anonymous token')
requireOK(await change(save('news','news',{...news,thumbnail:''},2),A))
requireOK(await change(pub((await review(A)).draft),A))
ok((await http(bucket+img,anon)).status>=400,'withdrawn image no longer accessible via storage')
// Even explicit confirmation of every ID must not permit emptying the live assortment.
const visibleBefore=await publicRows()
const removed=visibleBefore.filter(x=>x.kind==='bottle').map(x=>x.id).sort()
const fullSet=(await rows()).filter(x=>x.kind==='bottle')
for(const x of fullSet) {
  requireOK(await change(save('bottle',x.id,{...x.body,is_active:false},x.revision),A))
}
const allLoss=requireOK(await rpc(A,'loss_review'))
const emptyAttempt=await change({...pub(allLoss.draft),p_removed:removed,p_confirm:allLoss.confirmation},A)
ok(emptyAttempt.value.message==='empty_catalogue' && JSON.stringify(visibleBefore)===JSON.stringify(await publicRows()),
   'guard blocks an empty catalogue after 186 individual deactivations, even with exact confirmation')
const logout=await http('/auth/v1/logout',A,{},'POST')
ok(logout.status===204 && (await http('/auth/v1/token?grant_type=refresh_token',anon,{refresh_token:a.refresh})).status===400,
  'logout prevents refresh')
ok(denied(await rpc(A,'review')) && denied(await change(pub(0),A)), 'logged-out access token cannot read or write')

// Restore the seven app tables into a separate database. Only IDs are needed for auth FKs.
const tables=['august.import_origin','august.drafts','august.history','august.receipts','august.categories','august.editors','august.state','public.august_published']
const digest=tables.map(t=>"select count(*),encode(sha256(convert_to(coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by to_jsonb(x)::text),''),'UTF8')),'hex') from "+t+' x;').join('\n')
const dump=docker('exec',db,'pg_dump','-U','postgres','-d','postgres','--no-owner','--no-acl',...tables.flatMap(t=>['-t',t]))
const scratch='restore_'+uuid().replaceAll('-','')
sql('create database '+scratch+' template template0')
try {
  const read=input=>run('docker',['exec','-i',db,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',scratch],input)
  read("create schema august;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('"+a.id+"'),('"+b.id+"');\n"+dump+'\n')
  ok(read(digest)===sql(digest) && read("select count(*) from august.drafts where kind='bottle'")==='186',
    'pg_dump to isolated database restores row counts and SHA-256 for all eight app tables')
} finally {sql('drop database '+scratch)}
const bytes=await fetch(base+bucket+img,{headers:{apikey:admin,authorization:'Bearer '+admin},redirect:'error'})
const file=Buffer.from(await bytes.arrayBuffer())
ok(bytes.ok && file.equals(png),'synthetic private object matches original bytes')
requireOK(await http('/storage/v1/bucket',admin,{id:'test-restore',name:'test-restore',public:false}))
requireOK(await http('/storage/v1/object/test-restore/'+img,admin,file))
const restored=await fetch(base+'/storage/v1/object/test-restore/'+img,{headers:{apikey:admin,authorization:'Bearer '+admin},redirect:'error'})
ok(restored.ok && Buffer.from(await restored.arrayBuffer()).equals(png),'file restored in separate private bucket')
console.log('TOTAL',count)
