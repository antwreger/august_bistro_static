import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire('/private/tmp/august-qa-tools/package.json')
const { chromium, firefox, webkit } = require('playwright')
const { default: AxeBuilder } = require('@axe-core/playwright')
process.env.TMPDIR = '/private/tmp'
import menuSeed from './fixtures/foodMenuData.js'
import bottleSeed from './fixtures/bottlesData.js'
export const base = 'http://127.0.0.1:5173'
export const out = path.resolve(process.env.QA_OUT || 'qa')
export const fixture = {
  menu: JSON.parse(menuSeed.value),
  hours: {line1:'Tisdag – torsdag: 16:00–22:00',line2:'Fredag – lördag: 16:00–23:00',line3:'Söndag – måndag: Stängt'},
  news: Array.from({length:8},(_,i)=>({id:i,title:`${i+1}. Nyheter från August Bistro`,date:'2026-09-18',excerpt:'Ny cocktailmeny med säsongsingredienser och whiskeybaserade signaturdrinkar.',content:'<p>Välkommen till August Bistro och våra provningar.</p>'})),
  tastings: Array.from({length:8},(_,i)=>({id:i,title:`${i+1}. Nordiska fatval – specialserie`,date:'2026-10-15',time:'18:30',excerpt:'En kväll med nordiska buteljeringar och lokala fatexperiment.',details:'<p>Presentatör från importören går igenom fatval och smakprofilen.</p>',price:495,spots:12})),
  items: bottleSeed,
}
export async function mockApi(context, options={}) {
  const writes=[]
  await context.route('https://qa-api.august.invalid/**',async route=>{
    const req=route.request(), u=new URL(req.url()), p=u.pathname
    let status=200, body={ok:true}
    if(req.method()!=='GET') {
      writes.push({method:req.method(),path:p,body:req.postData()})
      status=options.failWrites?500:200
      body=options.failWrites?{error:'Simulated save failure'}:{ok:true}
    } else if(p==='/api/admin/session') {
      status=options.admin?200:401
      body=options.admin?{csrfToken:'qa-only-token',isMasterAdmin:options.admin==='master',username:'qa-admin',tenant:{id:1,slug:'a3d_dev'}}:{error:'Not authenticated'}
    } else if(p==='/api/admin/profile') body={username:'qa-admin',adminEmail:'qa@example.invalid'}
    else if(p==='/api/admin/tenants') body={tenants:[{id:1,slug:'a3d_dev',name:'August Bistro',active:true,admin:{username:'qa-admin',adminEmail:'qa@example.invalid'}}]}
    else if(p.endsWith('/items')) body=options.items||fixture.items
    else if(p.endsWith('/hours')) body={value:options.hours||fixture.hours}
    else if(p.includes('/content/')) {
      const key=p.split('/').at(-1)
      body={key,value:options[key]||fixture[key]||[]}
      if(options.failReads) {status=500;body={error:'Simulated load failure'}}
    }
    if(options.delay) await new Promise(r=>setTimeout(r,options.delay))
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)})
  })
  // Prevent any unexpected nonlocal requests or real booking/email/admin writes.
  await context.route(/https?:\/\/(?!127\.0\.0\.1|qa-api\.august\.invalid|fonts\.googleapis\.com|fonts\.gstatic\.com)/,r=>r.abort())
  return writes
}
export async function measure(page) {
  return page.evaluate(()=>{
    const visible=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.visibility!=='hidden'&&s.display!=='none'&&Number(s.opacity)>0&&r.width>0&&r.height>0&&!e.closest('#primary-nav:not(.open)')}
    const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}}
    const els=[...document.querySelectorAll('body *')].filter(visible)
    const overflow=els.filter(e=>{const r=e.getBoundingClientRect();return (r.left< -1||r.right>innerWidth+1)&&!e.matches('img,svg,path')&&!e.closest('.hero-bg,.background-image-wrapper > img, .ql-toolbar')}).map(e=>({tag:e.tagName,cls:typeof e.className==='string'?e.className:'',text:e.innerText?.slice(0,60),...rect(e)}))
    const smallTargets=[...document.querySelectorAll('button,a,input,select')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.height<24||r.width<24}).map(e=>({text:e.innerText?.slice(0,40),...rect(e)}))
    return {width:innerWidth,docWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,overflow:overflow.slice(0,25),smallTargets:smallTargets.slice(0,20),brokenImages:[...document.images].filter(e=>visible(e)&&e.complete&&!e.naturalWidth).map(e=>e.src),h1:document.querySelectorAll('h1').length,lang:document.documentElement.lang,text:document.body.innerText.slice(0,130)}
  })
}
async function run() {
  await fs.mkdir(path.join(out,'screenshots'),{recursive:true})
  const widths=[[320,568],[360,800],[390,844],[430,932],[560,800],[561,800],[600,800],[720,900],[721,900],[768,1024],[800,900],[801,900],[900,900],[901,900],[1024,768],[1150,900],[1151,900],[1280,800],[1440,900],[1920,1080],[2560,1440],[3840,2160],[844,390],[667,375]]
  const routes=['/','/meny','/dryck','/aktuellt','/dryckesprovningar','/news/0','/tasting/0','/news/missing','/404','/504','/ab-admin-portal/login','/ab-admin-portal/reset-password?token=qa']
  const readSaved=async name=>JSON.parse(await fs.readFile(path.join(out,name),'utf8').catch(()=>'[]'))
  const results=await readSaved('responsive-results.json'), a11y=await readSaved('accessibility-results.json')
  const browserFailures=[]
  for(const [engine,type] of Object.entries({chromium,firefox,webkit})) {
    const sizes=engine==='chromium'?widths:[[390,844],[768,1024],[1440,900],[844,390]]
    if(sizes.every(([w,h])=>routes.every(r=>results.some(x=>x.engine===engine&&x.width===w&&x.height===h&&x.route===r&&!x.testError)))) {console.log(`${engine}: reusing completed matrix`);continue}
    let browser
    try {browser=await type.launch({headless:true})} catch(error) {browserFailures.push({engine,error:error.message});console.log(`${engine}: launch failed`);continue}
    for(const [width,height] of sizes) {
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<900})
      await mockApi(context)
      const page=await context.newPage()
      let errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      for(const route of routes) {
        errors=[]
        try {
          await page.goto(base+route,{waitUntil:'networkidle'})
          await page.evaluate(()=>document.fonts.ready)
          const fonts=await page.evaluate(()=>({playfair:document.fonts.check('16px "Playfair Display"'),lato:document.fonts.check('16px "Lato"'),loaded:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family)}))
          const row={engine,route,width,height,...await measure(page),fonts,errors:[...errors]}
          results.push(row)
          if(engine==='chromium'&&[320,768,1440].includes(width)) {
            await page.screenshot({path:path.join(out,'screenshots',`${engine}-${width}-${route.split('?')[0].replaceAll('/','_')||'home'}.png`),fullPage:true})
          }
          if(engine==='chromium'&&[390,1440].includes(width)) {
            const scan=await new AxeBuilder({page}).analyze()
            a11y.push({route,width,violations:scan.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))})
          }
        } catch(e) {results.push({engine,route,width,height,testError:e.message})}
      }
      console.log(`${engine} ${width}x${height}: ${routes.length} pages checked`)
      await fs.writeFile(path.join(out,'responsive-results.json'),JSON.stringify(results,null,2))
      await fs.writeFile(path.join(out,'accessibility-results.json'),JSON.stringify(a11y,null,2))
      await context.close()
    }
    await browser.close()
  }
  await fs.writeFile(path.join(out,'browser-launch-failures.json'),JSON.stringify(browserFailures,null,2))
  console.log(`Completed ${results.length} page/viewport/browser combinations`)
}
if(process.argv[1]===new URL(import.meta.url).pathname) await run()
