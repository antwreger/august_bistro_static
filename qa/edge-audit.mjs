import fs from 'node:fs/promises'
import {createRequire} from 'node:module'
import {base,out,mockApi,measure,fixture} from './browser-audit.mjs'
const require=createRequire('/private/tmp/august-qa-tools/package.json')
const {chromium,webkit}=require('playwright')
const results=[]
for(const [engine,type] of Object.entries({chromium,webkit})){
const browser=await type.launch({headless:true})
async function check(name,options,fn){
 const context=await browser.newContext({viewport:options.viewport||{width:390,height:844}})
 await mockApi(context,options);const p=await context.newPage();p.setDefaultTimeout(5000)
 try{results.push({engine,name,...await fn(p)})}catch(e){results.push({engine,name,error:e.message})}
 await context.close();await fs.writeFile(out+'/edge-results.json',JSON.stringify(results,null,2));console.log(engine,name)
}
await check('Large drinks catalog clipped',{items:Array.from({length:150},(_,i)=>({...fixture.items[0],id:i,name:`Whisky ${String(i).padStart(3,'0')}`}))},async p=>{
 await p.goto(base+'/dryck',{waitUntil:'networkidle'})
 return p.locator('.dryck-column-content').first().evaluate(e=>({height:e.clientHeight,scrollHeight:e.scrollHeight,maxHeight:getComputedStyle(e).maxHeight,overflow:getComputedStyle(e).overflowY,items:e.querySelectorAll('.dryck-item').length,fullyVisibleItems:[...e.querySelectorAll('.dryck-item')].filter(x=>x.offsetTop+x.offsetHeight<=e.offsetTop+e.clientHeight).length}))
})
await check('Header overlap on 320px',{viewport:{width:320,height:568}},async p=>{
 await p.goto(base,{waitUntil:'networkidle'})
 return p.evaluate(()=>{const l=document.querySelector('.header-left').getBoundingClientRect(),i=document.querySelector('.insta-link').getBoundingClientRect();return {logo:l.toJSON(),instagram:i.toJSON(),overlapPx:Math.max(0,l.right-i.left)}})
})
await check('200 percent text resize',{viewport:{width:390,height:844}},async p=>{
 const rows=[];for(const route of ['/','/meny','/aktuellt','/dryck','/tasting/0']){await p.goto(base+route,{waitUntil:'networkidle'});await p.addStyleTag({content:'html { font-size: 200% !important; }'});rows.push({route,...await measure(p)})}return {rows}
})
for(const section of ['news','menu','bottles','tastings']){
await check('Admin editor '+section,{admin:true,viewport:{width:320,height:568}},async p=>{
 await p.goto(base+'/ab-admin-portal/'+section,{waitUntil:'networkidle'})
 const labels={news:'Lägg till nyhet',menu:'Lägg till rätt',bottles:'Lägg till flaska',tastings:'Ny provning'}
 await p.getByRole('button',{name:labels[section],exact:true}).first().click();await p.waitForTimeout(200)
 const m=await measure(p)
 const modal=await p.locator('.modal-content, .cms-bottle-editor .cms-editor-card, .cms-editorial-workspace .cms-editor-card').evaluateAll(es=>es.map(e=>({rect:e.getBoundingClientRect().toJSON(),clientHeight:e.clientHeight,scrollHeight:e.scrollHeight,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth})))
 await p.screenshot({path:out+`/screenshots/${engine}-editor-${section}-320.png`})
 return {measure:m,modal}
})}
await check('Admin landscape content reachability',{admin:true,viewport:{width:667,height:375}},async p=>{
 await p.goto(base+'/ab-admin-portal/menu',{waitUntil:'networkidle'});await p.screenshot({path:out+`/screenshots/${engine}-admin-landscape.png`})
 return p.evaluate(()=>({sidebar:document.querySelector('.admin-sidebar').getBoundingClientRect().toJSON(),content:document.querySelector('main').getBoundingClientRect().toJSON(),layout:document.querySelector('.admin-layout').getBoundingClientRect().toJSON()}))
})
await browser.close()
}
