import fs from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(new URL('../platform-api/package.json',import.meta.url))
const express=require('express')
process.env.ADMIN_SESSION_SECRET='qa-local-disposable-secret-not-a-production-secret'
process.env.PUBLIC_CACHE_TTL_MS='0'
process.env.PUBLIC_API_RATE_LIMIT_MAX_REQUESTS='3'
process.env.PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS='3'
const {default:pool}=await import('../platform-api/db.js')
const queries=[]
const tenantId='11111111-1111-4111-8111-111111111111'
pool.query=async(sql,params=[])=>{
 queries.push({sql,params})
 if(sql.includes('FROM public.admin_auth aa'))return {rows:[{id:'qa-tenant',username:'qa',password_hash:'unused',token_version:1,account_type:'tenant',tenant_id:tenantId,tenant_slug:'a3d_dev',tenant_name:'August Bistro'}]}
 if(sql.includes('FROM public.tenants'))return {rows:[{id:tenantId,slug:params[0],name:'QA disabled tenant',active:false}]}
 if(sql.includes('FROM public.items'))return {rows:[{id:'qa-item',tenant_id:tenantId,name:'QA private stock',is_active:false,metadata:{lagerantal:42,alder:'12'}}]}
 if(sql.includes('INSERT INTO public.tenant_content'))return {rows:[{key:params[1],value:JSON.parse(params[2])}]}
 return {rows:[]}
}
pool.connect=async()=>({query:pool.query,release(){}})
const {default:publicRoutes}=await import('../platform-api/routes/public.js')
const {createAdminSession}=await import('../platform-api/helpers/adminAuth.js')
const {normalizeBookingRequest}=await import('../platform-api/helpers/bookings.js')
const session=createAdminSession({id:'qa-tenant',source:'db',accountType:'tenant',username:'qa',tenantId,tenantSlug:'a3d_dev',tokenVersion:1})
const app=express();app.use(express.json());app.use('/api/public',publicRoutes)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
const base=`http://127.0.0.1:${server.address().port}`
const results=[]
async function request(name,path,options={}){
 const res=await fetch(base+path,options);const body=await res.json();results.push({name,status:res.status,body});return res
}
const authHeaders={'content-type':'application/json',cookie:`august_admin_session=${session.token}`,'x-admin-csrf':session.csrfToken}
try{
 await request('Unauthenticated stock and inactive item exposure','/api/public/a3d_dev/items?activeOnly=false')
 await request('Disabled tenant remains readable','/api/public/disabled/items')
 await request('Unauthenticated write denied','/api/public/a3d_dev/content/menu',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({value:[]})})
 await request('Missing CSRF denied','/api/public/a3d_dev/content/menu',{method:'PUT',headers:{...authHeaders,'x-admin-csrf':''},body:JSON.stringify({value:[]})})
 await request('Cross tenant write denied','/api/public/another-tenant/content/menu',{method:'PUT',headers:authHeaders,body:JSON.stringify({value:[]})})
 await request('Malformed menu accepted','/api/public/a3d_dev/content/menu',{method:'PUT',headers:authHeaders,body:JSON.stringify({value:[{title:'Broken section',items:null}]})})
 await request('News script sanitized','/api/public/a3d_dev/content/news',{method:'PUT',headers:authHeaders,body:JSON.stringify({value:[{id:1,content:'<script>alert(1)</script><p>Safe text</p>'}]})})
 const rates=[];for(let i=0;i<5;i++){const r=await fetch(base+'/api/public/a3d_dev/items',{headers:{'x-forwarded-for':'192.0.2.1'}});rates.push(r.status)}
 const rotated=await fetch(base+'/api/public/a3d_dev/items',{headers:{'x-forwarded-for':'192.0.2.2'}})
 results.push({name:'Rate limit trusts client-controlled forwarded IP when proxy does not sanitize',sameIp:rates,changedHeader:rotated.status})
 for(const data of [{date:'2020-01-01',time:'not a time',guests:'-4'},{date:'2026-99-99',time:'99:99',guests:'0'}]){
  try{const normalized=normalizeBookingRequest({name:'QA',email:'qa@example.invalid',...data});results.push({name:'Invalid booking fields accepted',input:data,accepted:normalized})}catch(e){results.push({name:'Invalid booking fields rejected',error:e.message})}
 }
 await fs.writeFile('qa/api-results.json',JSON.stringify({results,queries},null,2))
 console.log(JSON.stringify(results,null,2))
}finally{await new Promise(r=>server.close(r));await pool.end()}
