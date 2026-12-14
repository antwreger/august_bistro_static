import {execFileSync} from 'node:child_process'
import {createHmac,randomUUID as uuid} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

const project='august-bistro-stage1', db='supabase_db_'+project, base='http://127.0.0.1:58421'
function run(bin,args,input) {
  try {return execFileSync(bin,args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe'],maxBuffer:16e6}).trim()}
  catch {throw Error(bin+' failed (private details withheld)')}
}
const docker=(...args)=>run('docker',args)
const sql=input=>run('docker',['exec','-i',db,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],input)
let count=0
function ok(test,label){assert.ok(test,label);console.log('PASS',++count,label)}
const localSocket=process.env.DOCKER_HOST||docker('context','inspect','--format','{{.Endpoints.docker.Host}}')
ok(localSocket.startsWith('unix:///') && !process.env.DOCKER_CONTEXT &&
   JSON.parse(readFileSync('supabase/config.jsonc')).project_id===project &&
   !existsSync('supabase/.temp/project-ref') && readFileSync('supabase/.branches/_current_branch','utf8').trim()==='main' &&
   !['PGHOST','PGDATABASE','PGSERVICE','DATABASE_URL','SUPABASE_URL','SUPABASE_DB_URL','SUPABASE_PROJECT_ID'].some(k=>process.env[k]),
   'local Unix socket and unlinked project only')
const env=Object.fromEntries(run('supabase',['status','-o','env']).split('\n').map(l=>l.match(/^(\w+)="(.*)"$/)?.slice(1)).filter(Boolean))
ok(env.API_URL===base && new URL(env.DB_URL).host==='127.0.0.1:58422' &&
   docker('inspect','--format','{{index .Config.Labels "com.supabase.cli.project"}}',db)===project &&
   sql("select current_database()='postgres' and exists(select from supabase_migrations.schema_migrations where version='20261212000200')")==='t',
   'local API, database port, container label and migration')
const admin=env.SERVICE_ROLE_KEY, anon=env.ANON_KEY
assert(admin && anon)
async function http(path,token=anon,data,method=data===undefined?'GET':'POST',extra={}) {
  const blob=Buffer.isBuffer(data)
  const r=await fetch(base+path,{method,redirect:'error',headers:{
    apikey:token===admin?admin:anon,authorization:'Bearer '+token,
    'content-type':blob?'image/png':'application/json',...extra},body:blob?data:JSON.stringify(data),signal:AbortSignal.timeout(12000)})
  const raw=await r.text()
  let value
  try {value=JSON.parse(raw)}catch{value=raw}
  return {status:r.status,value}
}
function requireOK(r) {
  if(r.status<200||r.status>=300) throw Error('HTTP '+r.status+' '+(r.value?.code||''))
  return r.value
}
const rpc=(t,n,d={})=>http('/rest/v1/rpc/august_'+n,t,d)
const review=async t=>requireOK(await rpc(t,'review'))
const save=(kind,id,body,rev=0)=>({p_op:uuid(),p_action:'save',p_expected:rev,p_kind:kind,p_id:id,p_body:body})
const pub=rev=>({p_action:'publish',p_expected:rev,p_op:uuid()})
const change=(d,t)=>rpc(t,'change',d)
const publicRows=async()=>requireOK(await http('/rest/v1/august_published?order=kind,id'))
const denied=r=>[401,403,404].includes(r.status)
function totp(secret) {
  const bits=[...secret.replace(/=+$/,'')].map(c=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')).join('')
  const key=Buffer.from(bits.match(/.{8}/g).map(s=>parseInt(s,2)))
  const clock=Buffer.alloc(8)
  clock.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)))
  const mac=createHmac('sha1',key).update(clock).digest()
  return String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
const creds=()=>({email:uuid()+'@example.invalid',password:uuid()+'!Ax3'})
async function account(editor) {
  const login=creds()
  const u=requireOK(await http('/auth/v1/admin/users',admin,{...login,email_confirm:true,user_metadata:{editor:true}}))
  assert.match(u.id,/^[a-f0-9-]{36}$/)
  if(editor)sql("insert into august.editors(id) values ('"+u.id+"')")
  const session=requireOK(await http('/auth/v1/token?grant_type=password',anon,login))
  const low=session.access_token
  const factor=requireOK(await http('/auth/v1/factors',low,{factor_type:'totp',friendly_name:'test'}))
  const prefix='/auth/v1/factors/'+factor.id
  const challenge=requireOK(await http(prefix+'/challenge',low,{}))
  if(Date.now()%30000>28000)await wait(2200)
  const high=requireOK(await http(prefix+'/verify',low,{challenge_id:challenge.id,code:totp(factor.totp.secret)}))
  return {login,secret:factor.totp.secret,token:high.access_token,low,id:u.id,refresh:high.refresh_token}
}

export { totp,run,docker,db,sql,count,ok,base,admin,anon,http,requireOK,rpc,review,save,pub,change,publicRows,denied,creds,account }
