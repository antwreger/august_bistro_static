import fs from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire('/private/tmp/august-qa-tools/package.json')
const { chromium, webkit } = require('playwright')
const api = 'https://api.augustbistro.se'
const payloads = new Map()
for (const endpoint of ['hours','content/menu','content/news','content/tastings','items','categories']) {
  const path = '/api/public/a3d_dev/' + endpoint
  const body = execFileSync('curl', ['--fail','--silent','--show-error','--max-time','20',api+path], {encoding:'utf8'})
  JSON.parse(body)
  payloads.set(path,body)
}
// Render the local release with public production GET snapshots. No live writes,
// authentication, booking submissions or changes to the production site.
const results=[]
for (const [engine,type] of [['chromium',chromium],['webkit',webkit]]) {
 const browser=await type.launch({headless:true})
 const context=await browser.newContext()
 await context.route('**/*', async route=>{
  const req=route.request(), url=new URL(req.url())
  if(req.method()!=='GET') return route.abort()
  if(url.origin===api) {
   const body=payloads.get(url.pathname)
   return body?route.fulfill({status:200,contentType:'application/json',body}):route.abort()
  }
  if(url.hostname==='127.0.0.1'||url.hostname==='augustbistro.se'||url.hostname==='www.augustbistro.se'||url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com')return route.continue()
  return route.abort()
 })
 for(const width of [390,1440]) {
  const page=await context.newPage();await page.setViewportSize({width,height:900})
  for(const path of ['/','/meny','/dryck','/aktuellt','/dryckesprovningar']) {
   const errors=[]; const listener=e=>errors.push(e.message);page.on('pageerror',listener)
   await page.goto('http://127.0.0.1:5174'+path);await page.waitForTimeout(700)
   const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,alerts:[...document.querySelectorAll('[role=alert]')].map(x=>x.textContent),brokenImages:[...document.images].filter(x=>x.getBoundingClientRect().width&&x.complete&&!x.naturalWidth).map(x=>x.src)}))
   results.push({engine,width,path,...state,errors,passed:!errors.length&&!state.overflow&&!state.alerts.length&&!state.brokenImages.length})
   page.off('pageerror',listener)
  }
  await page.close()
 }
 await browser.close()
}
await fs.writeFile('qa/design/live-content-results.json',JSON.stringify(results,null,2))
console.log(JSON.stringify({checks:results.length,failures:results.filter(x=>!x.passed)},null,2))
if(results.some(x=>!x.passed))process.exitCode=1
