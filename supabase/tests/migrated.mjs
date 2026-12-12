// Disposable rehearsal only. Never print data from the restored catalogue.
import {spawnSync} from 'node:child_process'
import {randomUUID as uuid} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {sql,count,ok,http,requireOK,rpc,review,save,pub,change,publicRows,denied,account,anon} from './local.mjs'
const archive=process.argv[2]
const invoke=mode=>spawnSync('python3',['scripts/august_import.py',archive,'--mode',mode],{encoding:'utf8',timeout:45000})
ok(archive && invoke('verify').status===0,'verified local import required before testing')
ok(sql('select not exists(select from auth.users) and not exists(select from august.editors) and not exists(select from august.receipts)')==='t','no production identities or operations imported')
const editor=await account(true), other=await account(false), t=editor.token
const start=await review(t), live=await publicRows()
const row=start.rows.find(x=>x.kind==='bottle' && live.some(y=>y.id===x.id))
const hours=start.rows.find(x=>x.kind==='hours')
const untouched=x=>x.rows.filter(y=>y.id!==row.id && y.kind!=='hours')
const temp=save('bottle',row.id,{...row.body,name:'TEST-ONLY',metadata:{...row.body.metadata,lagerantal:'PRIVATE-TEST'}},1)
for(const who of [anon,other.token,editor.low]){
  ok(denied(await rpc(who,'review')) && denied(await change(temp,who)) && denied(await change(pub(start.draft),who)) &&
    denied(await rpc(who,'history',{p_kind:row.kind,p_id:row.id})),'anonymous, non-editor or low assurance access denied')
}
for(const who of [anon,other.token,t]){
  const privateData=await http('/rest/v1/import_origin',who,undefined,'GET',{'accept-profile':'august'})
  if(![404,406].includes(privateData.status))throw Error('private schema accessible')
}
ok(sql("select not has_table_privilege('authenticated','august.import_origin','select,update,insert,delete') and not has_table_privilege('anon','august.import_origin','select,update,insert,delete')")==='t','no client read/write access to import provenance')
requireOK(await change(temp,t))
const edited=await review(t)
ok(same(start.rows.filter(x=>x.id!==row.id),edited.rows.filter(x=>x.id!==row.id)) && same(live,await publicRows()),'edit leaves all unrelated records and entire public projection intact')
const retry=invoke('apply')
ok(retry.status!==0 && retry.stderr.includes('changed fields') && same(edited,await review(t)),'repeat import refuses newer draft and preserves every row')
ok((await change({...temp,p_op:uuid()},t)).status===409,'optimistic conflict after migrated edit')
requireOK(await change(save('hours','hours',{lines:['TEST']},1),t))
const both=pub((await review(t)).draft)
sql("alter table public.august_published add constraint abort_test check(kind<>'hours' or body->'lines'->>0<>'TEST') not valid")
try {
  const err=await change(both,t)
  ok(err.value.code==='23514' && same(live,await publicRows()) && !requireOK(await rpc(t,'receipt',{p_op:both.p_op})),'atomic rollback on second object with migrated data')
} finally {sql('alter table public.august_published drop constraint abort_test')}
requireOK(await change(both,t))
const visible=await publicRows()
ok(visible.find(x=>x.id===row.id).body.name==='TEST-ONLY' && visible.find(x=>x.kind==='hours').body.lines[0]==='TEST' &&
   !JSON.stringify(visible).includes('PRIVATE-TEST'),'successful atomic retry without private data')
for(const x of [row,hours])requireOK(await change({p_action:'restore',p_op:uuid(),p_expected:2,p_restore:1,p_kind:x.kind,p_id:x.id},t))
requireOK(await change(pub((await review(t)).draft),t))
const final=await review(t)
ok(same(await publicRows(),live) && same(untouched(final),untouched(start)) &&
    final.rows.every((x,i)=>same(x.body,start.rows[i].body)),'exact restoration of all original bodies and public rows')
const history=requireOK(await rpc(t,'history',{p_kind:row.kind,p_id:row.id}))
ok(history.length===3 && same(history[0].body,row.body) && same(history[2].body,row.body),'three immutable revisions from import to restore')
const end=invoke('apply')
ok(end.status!==0 && same(final,await review(t)),'import cannot erase newer history after content returns to original')
console.log('TOTAL',count)
