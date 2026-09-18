import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const resultDir = process.env.QA_OUT || 'qa/after'
import {createRequire} from 'node:module'
const require=createRequire(new URL('../platform-api/package.json',import.meta.url))
const express=require('express')
process.env.ADMIN_SESSION_SECRET='qa-local-disposable-secret-not-a-production-secret'
process.env.PUBLIC_CACHE_TTL_MS='30000'
process.env.PUBLIC_API_RATE_LIMIT_MAX_REQUESTS='20'
process.env.PUBLIC_API_LARGE_LIST_RATE_LIMIT_MAX_REQUESTS='20'
const {default:pool}=await import('../platform-api/db.js')
const tenantId='11111111-1111-4111-8111-111111111111'
let active=true
const inventory=[{id:'public-item',name:'Visible',is_active:true,metadata:{lagerantal:42,alder:'12',privateNote:'internal'}},{id:'inactive-item',name:'Draft',is_active:false,metadata:{lagerantal:9}}]
pool.query=async(sql,params=[])=>{
 if(sql.includes('FROM public.admin_auth aa'))return {rows:[{id:'qa-tenant',username:'qa',password_hash:'unused',token_version:1,account_type:'tenant',tenant_id:tenantId,tenant_slug:'a3d_dev',tenant_name:'August Bistro'}]}
 if(sql.includes('FROM public.tenants'))return {rows:[{id:tenantId,slug:'a3d_dev',name:'QA tenant',active}]}
 if(sql.includes('FROM public.items'))return {rows:sql.includes('AND i.is_active = true')?inventory.filter(x=>x.is_active):inventory}
 if(sql.includes('INSERT INTO public.tenant_content'))return {rows:[{key:params[1],value:JSON.parse(params[2])}]}
 return {rows:[]}
}
pool.connect=async()=>({query:pool.query,release(){}})
const {default:routes}=await import('../platform-api/routes/public.js')
const {createAdminSession}=await import('../platform-api/helpers/adminAuth.js')
const {normalizeBookingRequest}=await import('../platform-api/helpers/bookings.js')
const {sanitizeRichTextHtml}=await import('../platform-api/helpers/sanitizeHtml.js')
const session=createAdminSession({id:'qa-tenant',source:'db',accountType:'tenant',username:'qa',tenantId,tenantSlug:'a3d_dev',tokenVersion:1})
const app=express();app.use(express.json());app.use('/api/public',routes)
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
const base=`http://127.0.0.1:${server.address().port}/api/public`
const headers={'content-type':'application/json',cookie:`august_admin_session=${session.token}`,'x-admin-csrf':session.csrfToken}
const results=[]
async function check(name,fn){await fn();results.push({name,passed:true});console.log('PASS',name)}
const get=(path,extra={})=>fetch(base+path,extra)
const put=(path,value,h=headers)=>get(path,{method:'PUT',headers:h,body:JSON.stringify({value})})
try {
 await check('Public inventory omits private fields and ignores activeOnly=false',async()=>{
  const r=await get('/a3d_dev/items?activeOnly=false');assert.equal(r.status,200);const body=await r.json();assert.equal(body.length,1);assert.equal(body[0].metadata.alder,'12');assert.equal(body[0].metadata.lagerantal,undefined);assert.equal(body[0].metadata.privateNote,undefined)
 })
 await check('Admin inventory requires authentication',async()=>assert.equal((await get('/a3d_dev/admin/items')).status,401))
 await check('Authorized admin sees stock and inactive items without caching',async()=>{
  const r=await get('/a3d_dev/admin/items?activeOnly=false',{headers});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const data=await r.json();assert.equal(data.length,2);assert.equal(data[0].metadata.lagerantal,42)
 })
 await check('Cross-tenant admin reads are forbidden',async()=>assert.equal((await get('/other/admin/items',{headers})).status,403))
 await check('Public cached reads reject a newly disabled tenant',async()=>{active=false;assert.equal((await get('/a3d_dev/items?activeOnly=false')).status,404)})
 await check('Existing tenant session stops working on deactivation',async()=>{assert.equal((await get('/a3d_dev/admin/items',{headers})).status,401);active=true})
 await check('Malformed menu saves are rejected',async()=>assert.equal((await put('/a3d_dev/content/menu',[{title:'Broken',items:null}])).status,400))
 await check('Valid menu saves still work',async()=>assert.equal((await put('/a3d_dev/content/menu',[{title:'Dessert',items:[{name:'Cake',price:'50',addons:['Cream']}]}])).status,200))
 await check('Unauthenticated writes are denied',async()=>assert.equal((await put('/a3d_dev/content/menu',[],{'content-type':'application/json'})).status,401))
 await check('Missing CSRF is denied',async()=>assert.equal((await put('/a3d_dev/content/menu',[],{...headers,'x-admin-csrf':''})).status,403))
 await check('Cross-tenant writes are denied',async()=>assert.equal((await put('/other/content/menu',[])).status,403))
 await check('Quill bullets become semantic lists while unsafe HTML is removed',async()=>{
  const output=sanitizeRichTextHtml('<ol><li data-list="bullet">Bullet</li><li data-list="ordered">Number</li></ol><script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">Link</a>')
  assert.match(output,/<ul><li>Bullet<\/li><\/ul><ol><li>Number<\/li><\/ol>/);assert.doesNotMatch(output,/script|onerror|javascript:|data-list/)
 })
 await check('Malformed and past booking inputs are rejected',async()=>{
  const valid={name:'QA',email:'qa@example.invalid',date:'2099-10-15',time:'18:30',guests:'2'}
  for(const bad of [{date:'2020-01-01'},{date:'2099-02-30'},{date:'2099-99-99'},{time:'not a time'},{time:'24:00'},{guests:'-4'},{guests:'0'},{guests:'1.5'},{guests:'101'},{booking_type:'unknown'}])assert.throws(()=>normalizeBookingRequest({...valid,...bad}),{code:'INVALID_BOOKING_REQUEST'})
  assert.equal(normalizeBookingRequest(valid).guests,'2')
 })
 await check('Spoofed forwarding headers do not bypass the rate limit',async()=>{
  let response;for(let i=0;i<22;i++)response=await get('/a3d_dev/items');assert.equal(response.status,429)
  assert.equal((await get('/a3d_dev/items',{headers:{'x-forwarded-for':'192.0.2.222','x-real-ip':'192.0.2.222'}})).status,429)
 })
} finally {
 await fs.mkdir(resultDir,{recursive:true});await fs.writeFile(resultDir+'/api-regression-results.json',JSON.stringify(results,null,2));await new Promise(r=>server.close(r));await pool.end()
}
