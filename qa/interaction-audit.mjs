import fs from 'node:fs/promises'
import {createRequire} from 'node:module'
import {base,out,mockApi,measure,fixture} from './browser-audit.mjs'
const require=createRequire('/private/tmp/august-qa-tools/package.json')
const {chromium}=require('playwright')
const {default:AxeBuilder}=require('@axe-core/playwright')
const browser=await chromium.launch({headless:true})
const matches = name => !process.env.QA_SCENARIO || name.toLowerCase().includes(process.env.QA_SCENARIO.toLowerCase())
const results=process.env.QA_SCENARIO ? JSON.parse(await fs.readFile(out+'/interaction-results.json','utf8')).filter(r=>!matches(r.name)) : []
async function scenario(name,options,fn){
  if (!matches(name)) return
  const context=await browser.newContext({viewport:{width:390,height:844},...options.context})
  const writes=await mockApi(context,options)
  const page=await context.newPage();page.setDefaultTimeout(6000)
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  try{results.push({name,...await fn(page,writes),errors})}catch(e){results.push({name,testError:e.message,errors})}
  await context.close()
  await fs.writeFile(out+'/interaction-results.json',JSON.stringify(results,null,2))
  console.log(name)
}
await scenario('Closed mobile menu remains in keyboard tab order',{},async p=>{
  await p.goto(base,{waitUntil:'networkidle'});await p.keyboard.press('Tab');await p.keyboard.press('Tab')
  return p.evaluate(()=>({focused:document.activeElement.outerHTML,navOpen:document.querySelector('#primary-nav').classList.contains('open'),navOpacity:getComputedStyle(document.querySelector('#primary-nav')).opacity}))
})
await scenario('Missing article hamburger',{},async p=>{
  await p.goto(base+'/news/missing',{waitUntil:'networkidle'});await p.locator('#hamburger').click()
  return {expanded:await p.locator('#hamburger').getAttribute('aria-expanded'),overlayCount:await p.locator('#nav-overlay').count()}
})
await scenario('Landscape mobile navigation reachability',{context:{viewport:{width:667,height:375}}},async p=>{
  await p.goto(base,{waitUntil:'networkidle'});await p.locator('#hamburger').click();await p.waitForTimeout(200)
  await p.screenshot({path:out+'/screenshots/landscape-menu.png'})
  return p.locator('#primary-nav').evaluate(e=>({height:e.getBoundingClientRect().height,viewport:innerHeight,overflowY:getComputedStyle(e).overflowY,lastLink:e.querySelector('li:last-child').getBoundingClientRect().toJSON(),bodyOverflow:getComputedStyle(document.body).overflowY}))
})
await scenario('Open mobile menu resize to desktop',{},async p=>{
  await p.goto(base,{waitUntil:'networkidle'});await p.locator('#hamburger').click();await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(200)
  return p.evaluate(()=>({bodyClass:document.body.className,overflowY:getComputedStyle(document.body).overflowY,overlayHidden:document.querySelector('#nav-overlay').hidden,hamburgerDisplay:getComputedStyle(document.querySelector('#hamburger')).display}))
})
await scenario('Booking focus, semantics and body scroll',{},async p=>{
  await p.goto(base+'/meny',{waitUntil:'networkidle'});await p.getByRole('button',{name:/^Boka (ett )?bord$/,exact:true}).click()
  const initial=await p.evaluate(()=>({focus:document.activeElement.outerHTML,bodyOverflow:getComputedStyle(document.body).overflowY,role:document.querySelector('.booking-modal').getAttribute('role'),ariaModal:document.querySelector('.booking-modal').getAttribute('aria-modal')}))
  await p.locator('.booking-modal-actions button').last().focus();await p.keyboard.press('Tab')
  const tabAfterLast=await p.evaluate(()=>({inModal:!!document.activeElement.closest('.booking-modal'),focus:document.activeElement.outerHTML.slice(0,200)}))
  await p.screenshot({path:out+'/screenshots/booking-mobile.png'})
  await p.keyboard.press('Escape')
  return {initial,tabAfterLast,escapeClosed:await p.locator('.booking-modal').count()===0}
})
await scenario('Booking 320px overflow',{context:{viewport:{width:320,height:568}}},async p=>{
  await p.goto(base+'/meny',{waitUntil:'networkidle'});await p.getByRole('button',{name:/^Boka (ett )?bord$/,exact:true}).click()
  await p.locator('.booking-modal-actions').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/screenshots/booking-320-actions.png'})
  return {measure:await measure(p),modal:await p.locator('.booking-modal').evaluate(e=>({clientWidth:e.clientWidth,scrollWidth:e.scrollWidth}))}
})
await scenario('Hero table booking',{},async p=>{
  await p.goto(base+'/',{waitUntil:'networkidle'});await p.locator('.hero-section').getByRole('button',{name:'Boka bord',exact:true}).click()
  return {date:await p.locator('#booking-date').inputValue(),time:await p.locator('#booking-time').inputValue(),title:await p.locator('.booking-modal-title').innerText()}
})
await scenario('Booking mock submission',{},async(p,writes)=>{
  await p.goto(base+'/meny',{waitUntil:'networkidle'});await p.getByRole('button',{name:/^Boka (ett )?bord$/,exact:true}).click()
  for(const [id,value] of Object.entries({'name':'QA Local Only','email':'qa@example.invalid','date':'2026-10-15','time':'18:30','guests':'2'}))await p.locator('#booking-'+id).fill(value)
  await p.locator('.booking-modal button[type=submit]').click();await p.waitForTimeout(200)
  return {success:await p.locator('.booking-msg-success').innerText(),writes}
})
await scenario('News pagination and drink search',{},async p=>{
  await p.goto(base+'/aktuellt',{waitUntil:'networkidle'});const before=await p.locator('.news-card').count();await p.getByRole('button',{name:'2',exact:true}).click();const after=await p.locator('.news-card').count()
  await p.goto(base+'/dryck',{waitUntil:'networkidle'});await p.getByPlaceholder('Sök dryck...').fill('Glenlivet');const matches=await p.locator('.dryck-item').count();await p.locator('.dryck-item-header').first().click();const expanded=await p.locator('.dryck-details-panel').count()
  return {before,after,matches,expanded}
})
await scenario('Numeric age metadata crash',{items:[{...fixture.items[0],metadata:{...fixture.items[0].metadata,ålder:12}}]},async p=>{
  await p.goto(base+'/dryck',{waitUntil:'networkidle'});return {rootText:await p.locator('#root').innerText()}
})
await scenario('Failed public content loading',{failReads:true},async p=>{
  const pages=[];for(const route of ['/meny','/aktuellt','/dryckesprovningar']){await p.goto(base+route,{waitUntil:'networkidle'});pages.push({route,text:await p.locator('body').innerText()})}return {pages}
})
await scenario('Failed admin load can overwrite menu',{admin:true,failReads:true},async(p,writes)=>{
  await p.goto(base+'/ab-admin-portal/menu',{waitUntil:'networkidle'});return {writes,editControls:await p.getByRole('button',{name:'Lägg till sektion',exact:true}).count(),retryVisible:await p.getByRole('button',{name:'Försök igen',exact:true}).isVisible()}
})
await scenario('Failed food-menu save mutates state',{admin:true,failWrites:true},async p=>{
  await p.goto(base+'/ab-admin-portal/menu',{waitUntil:'networkidle'});p.on('dialog',d=>d.accept())
  const before=await p.locator('.menu-item-row').count();await p.getByTitle('Ta bort',{exact:true}).first().click();await p.waitForTimeout(300)
  await p.getByRole('button',{name:'Lägg till sektion',exact:true}).click();await p.getByLabel('Sektionsrubrik',{exact:true}).fill('force render')
  return {before,afterFailedSave:await p.locator('.menu-item-row').count()}
})
await scenario('Reduced motion carousel',{context:{reducedMotion:'reduce'}},async p=>{
  await p.goto(base,{waitUntil:'networkidle'});return {animation:await p.locator('.carousel-image.is-visible').evaluate(e=>getComputedStyle(e).animationName)}
})
const admin=[]
for(const width of [320,390,768,1024,1440]) {
  for(const section of ['news','menu','bottles','tastings','hours','profile','tenant-admins']) {
    await scenario(`Admin layout ${section} ${width}`,{admin:section==='tenant-admins'?'master':true,context:{viewport:{width,height:900}}},async p=>{
      await p.goto(base+'/ab-admin-portal/'+section,{waitUntil:'networkidle'})
      const m=await measure(p)
      if([320,1440].includes(width))await p.screenshot({path:out+`/screenshots/admin-${section}-${width}.png`,fullPage:true})
      const a=width===390?await new AxeBuilder({page:p}).analyze():null
      const row={section,width,...m,violations:a?.violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length}))};admin.push(row);return row
    })
  }
}
if(admin.length) await fs.writeFile(out+'/admin-results.json',JSON.stringify(admin,null,2))
await browser.close()
