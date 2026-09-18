import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {base,mockApi,measure} from './browser-audit.mjs'
const require=createRequire('/private/tmp/august-qa-tools/package.json')
const {chromium,webkit}=require('playwright'),{default:AxeBuilder}=require('@axe-core/playwright')
const dir='qa/design',rows=JSON.parse(await fs.readFile(dir+'/responsive-results.json','utf8')),a11y=JSON.parse(await fs.readFile(dir+'/accessibility-results.json','utf8')),checks=[]
for(const [engine,type] of Object.entries({chromium,webkit})){
 const browser=await type.launch({headless:true})
 for(const [width,height] of [[320,568],[390,844],[768,1024],[1440,900]]){
  const c=await browser.newContext({viewport:{width,height}});await mockApi(c);const p=await c.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message))
  for(const route of ['/','/dryck','/meny','/tasting/0']){
   errors=[];await p.goto(base+route,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready)
   const row={engine,route,width,height,...await measure(p),errors:[...errors]};assert.deepEqual(row.errors,[]);assert.deepEqual(row.overflow,[]);assert.deepEqual(row.brokenImages,[])
   const i=rows.findIndex(r=>r.engine===engine&&r.route===route&&r.width===width&&r.height===height);if(i>=0)rows[i]=row
   if(engine==='chromium'&&[390,1440].includes(width)){
    const scan=await new AxeBuilder({page:p}).analyze();assert.deepEqual(scan.violations.map(v=>v.id),[])
    const a=a11y.findIndex(r=>r.route===route&&r.width===width);a11y[a]={route,width,violations:[]}
   }
   await p.screenshot({path:`${dir}/screenshots/${engine}-${width}-${route.replaceAll('/','_')}.png`,fullPage:true});checks.push({engine,route,width,height,passed:true})
  }
  await c.close()
 }
 await browser.close()
}
await fs.writeFile(dir+'/responsive-results.json',JSON.stringify(rows,null,2));await fs.writeFile(dir+'/accessibility-results.json',JSON.stringify(a11y,null,2));await fs.writeFile(dir+'/final-layout-checks.json',JSON.stringify(checks,null,2));console.log('PASS',checks.length,'final layout and accessibility checks')
