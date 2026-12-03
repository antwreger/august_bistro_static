import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const resultDir = process.env.QA_OUT || 'qa/after'
import {createRequire} from 'node:module'
import {base,mockApi,fixture,measure} from './browser-audit.mjs'
const require=createRequire('/private/tmp/august-qa-tools/package.json')
const {chromium,webkit}=require('playwright')
const {default:AxeBuilder}=require('@axe-core/playwright')
const results=process.env.QA_CASE ? JSON.parse(await fs.readFile(resultDir+'/ui-regression-results.json','utf8')).filter(r=>!r.name.includes(process.env.QA_CASE)) : []
for(const [engine,type] of Object.entries({chromium,webkit})){
 const browser=await type.launch({headless:true})
 async function check(name,options,fn){
  if(process.env.QA_CASE && !name.includes(process.env.QA_CASE)) return
  const c=await browser.newContext({viewport:{width:390,height:844},...options.context});const writes=await mockApi(c,options);const p=await c.newPage();p.setDefaultTimeout(6000);const errors=[];p.on('pageerror',e=>errors.push(e.message))
  try{await fn(p,writes);assert.deepEqual(errors,[]);results.push({engine,name,passed:true});console.log('PASS',engine,name)}
  catch(error){results.push({engine,name,passed:false,error:error.message});console.error('FAIL',engine,name,error.message)}
  finally{await c.close();await fs.writeFile(resultDir+'/ui-regression-results.json',JSON.stringify(results,null,2))}
 }
 const goto=(p,route)=>p.goto(base+route,{waitUntil:'networkidle'})
 await check('All 150 drinks are reachable',{items:Array.from({length:150},(_,i)=>({...fixture.items[0],id:i,name:`Whisky ${i}`}))},async p=>{
  await goto(p,'/dryck');assert.equal(await p.locator('.dryck-item').count(),150);await p.locator('.dryck-item').last().scrollIntoViewIfNeeded();await p.setViewportSize({width:1440,height:900});await p.getByRole('button',{name:'Alla',exact:true}).click();const box=p.locator('.dryck-column-content').first();assert.equal(await box.locator('.dryck-item').count(),150);assert.ok(await box.evaluate(e=>e.scrollHeight<=e.clientHeight+1));await p.setViewportSize({width:390,height:844});assert.ok(await box.evaluate(e=>e.scrollHeight<=e.clientHeight+1));await box.locator('.dryck-item').last().scrollIntoViewIfNeeded()
 })
 await check('Hidden navigation, missing page navigation and resize cleanup',{},async p=>{
  await goto(p,'/news/missing');assert.equal(await p.locator('#primary-nav').evaluate(e=>e.inert),true);await p.locator('#hamburger').click();assert.equal(await p.locator('#hamburger').getAttribute('aria-expanded'),'true');await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(200);assert.equal(await p.locator('#nav-overlay').evaluate(e=>e.hidden),true);assert.equal(await p.locator('#primary-nav').evaluate(e=>e.inert),false)
 })
 await check('Landscape navigation can scroll to its last link',{context:{viewport:{width:667,height:375}}},async p=>{
  await goto(p,'/');await p.locator('#hamburger').click();const last=p.locator('#primary-nav li:last-child a');await last.scrollIntoViewIfNeeded();assert.ok(await last.evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1))
 })
 await check('Booking focus, time prefill, keyboard containment and restoration',{},async p=>{
  await goto(p,'/tasting/0');const trigger=p.getByRole('button',{name:'Boka plats',exact:true});await trigger.focus();await trigger.click();assert.equal(await p.getByRole('dialog').count(),1);assert.equal(await p.locator('#booking-time').inputValue(),'18:30');assert.equal(await p.getByRole('dialog').evaluate(e=>e.contains(document.activeElement)),true,'initial focus');await p.getByRole('button',{name:'Avbryt',exact:true}).focus();await p.keyboard.press('Tab');assert.equal(await p.locator('.booking-modal-close').evaluate(e=>e===document.activeElement),true,'tab containment');await p.keyboard.press('Escape');await p.getByRole('dialog').waitFor({state:'hidden'});assert.equal(await trigger.evaluate(e=>e===document.activeElement),true,'focus restoration')
 })
 await check('Failed menu load blocks editing and writes',{admin:true,failReads:true},async(p,writes)=>{
  await goto(p,'/ab-admin-portal/menu');assert.equal(await p.getByRole('button',{name:'Lägg till sektion',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'Försök igen'}).isVisible(),true);assert.equal(writes.length,0)
 })
 await check('Failed delete leaves every dish intact',{admin:true,failWrites:true},async p=>{
  await goto(p,'/ab-admin-portal/menu');p.on('dialog',d=>d.accept());const count=await p.locator('.menu-item-row').count();await p.getByTitle('Ta bort',{exact:true}).first().click();await p.waitForTimeout(200);await p.getByRole('button',{name:'Lägg till sektion',exact:true}).click();await p.getByLabel('Sektionsrubrik',{exact:true}).fill('render');assert.equal(await p.locator('.menu-item-row').count(),count)
 })
 await check('Landscape admin content is scrollable and actionable',{admin:true,context:{viewport:{width:667,height:375}}},async p=>{
  await goto(p,'/ab-admin-portal/menu');const button=p.getByRole('button',{name:'Lägg till rätt',exact:true}).first();await button.scrollIntoViewIfNeeded();assert.ok(await button.evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));await button.click();assert.equal(await p.locator('.modal-content').count(),1);await p.screenshot({path:`${resultDir}/screenshots/${engine}-landscape-admin-reachable.png`})
 })
 await check('Enlarged text fits public pages',{},async p=>{
  for(const route of ['/','/meny','/dryck','/aktuellt','/tasting/0']){await goto(p,route);await p.addStyleTag({content:'html {font-size:200% !important}'});assert.deepEqual((await measure(p)).overflow,[],route)}
 })
 await check('Numeric bottle age renders safely',{items:[{...fixture.items[0],metadata:{...fixture.items[0].metadata,ålder:12}}]},async p=>{
  await goto(p,'/dryck');assert.equal(await p.locator('.dryck-item').count(),1)
 })
 await check('Malformed menu shows recovery UI',{menu:[{title:'Broken',items:null}]},async p=>{await goto(p,'/meny');assert.equal(await p.getByRole('alert').count(),1);assert.equal(await p.locator('header').count(),1)})
 await check('Admin controls have accessible names and headings',{admin:true},async p=>{
  for(const section of ['news','menu','bottles','tastings','hours','profile']){await goto(p,'/ab-admin-portal/'+section);const scan=await new AxeBuilder({page:p}).analyze();assert.deepEqual(scan.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],section)}
 })
 await check('Rich-text editor saves semantic bullet lists',{admin:true},async(p,writes)=>{
  await goto(p,'/ab-admin-portal/news');await p.getByRole('button',{name:'Lägg till nyhet',exact:true}).click();await p.getByLabel('Rubrik',{exact:true}).fill('QA bullet test');await p.getByLabel('Kort utdrag (visas i listan)',{exact:true}).fill('QA excerpt');await p.locator('.ql-editor').fill('Bullet point');await p.locator('.ql-list[value="bullet"]').click();await p.getByRole('button',{name:'Spara',exact:true}).click();await p.waitForTimeout(200);assert.ok(writes.length>0);const payload=JSON.parse(writes.at(-1).body);assert.match(payload.value.find(x=>x.title==='QA bullet test').content,/<ul>/)
 })
 await check('Design filters and four-card pagination',{},async p=>{
  await goto(p,'/dryck');assert.equal(await p.getByRole('button',{name:'Whiskey',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.dryck-item').count(),1)
  await p.getByRole('button',{name:'Rom',exact:true}).click();assert.match(await p.locator('.dryck-item').innerText(),/Plantation/)
  await p.getByPlaceholder('Sök dryck...').fill('no such bottle');assert.equal(await p.locator('.dryck-item').count(),0);await p.getByRole('button',{name:'Rensa sökning',exact:true}).click();assert.equal(await p.locator('.dryck-item').count(),1)
  await p.locator('.filter-btn').click();await p.getByRole('button',{name:'Skottland',exact:true}).click();assert.equal(await p.locator('.dryck-item').count(),0);await p.getByRole('button',{name:'Rensa alla filter',exact:true}).click();assert.equal(await p.locator('.dryck-item').count(),1);assert.equal(await p.getByRole('button',{name:'Rom',exact:true}).getAttribute('aria-pressed'),'true')
  await p.locator('.filter-btn').click();assert.equal(await p.locator('#dryck-filter-panel').evaluate(e=>e.inert),true)
  await p.setViewportSize({width:1440,height:900});await p.getByRole('button',{name:'Alla',exact:true}).click();assert.equal(await p.locator('.dryck-item').count(),2)
  for(const route of ['/aktuellt','/dryckesprovningar']){await goto(p,route);assert.equal(await p.locator('.news-card').count(),4);await p.getByRole('button',{name:'2',exact:true}).click();assert.equal(await p.locator('.news-card').count(),4)}
 })
 await browser.close()
}
assert.ok(results.every(r=>r.passed),'Browser regression failures: inspect qa/after/ui-regression-results.json')
