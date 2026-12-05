import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile,mkdir,writeFile } from 'node:fs/promises'
import { resolve,join,sep,dirname } from 'node:path'
const root=resolve(process.env.QA_SITE_DIR)
export async function assets(request) {
  try {
    let path=decodeURIComponent(new URL(request.url).pathname)
    if(!/\.[a-z0-9]+$/i.test(path)) path=path.replace(/\/$/,'')+'/index.html'
    const file=resolve(root,'.'+path)
    if(!file.startsWith(root+sep)) return new Response(null,{status:404})
    const bytes=await readFile(file), extension=file.split('.').at(-1)
    const type={js:'application/javascript',css:'text/css',html:'text/html',png:'image/png',webp:'image/webp',jpg:'image/jpeg',ico:'image/x-icon',woff2:'font/woff2',ttf:'font/ttf'}[extension]||'application/octet-stream'
    return new Response(bytes,{headers:{'Content-Type':type}})
  } catch { return new Response(null,{status:404}) }
}
export async function runBrowser({mf,jwt,f,origin}) {
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
  const out=resolve(process.env.QA_OUT||'../../outputs/hosted-cms-checks'); await mkdir(out,{recursive:true})
  const docs=JSON.parse(await readFile(join(dirname(root),'site-content.json'),'utf8'))
  for(const [key,value] of Object.entries(docs)) f.state.setFile('content/'+key+'.json',value)
  const rows=JSON.parse(await readFile(join(dirname(root),'catalogue.json'),'utf8')).items.slice(0,2).map(row=>({...row,is_active:true}))
  for(const row of rows) f.state.setFile('bottles/'+row.id+'.json',row)
  const snapshot=await f.client.snapshot()
  f.state.setFile('catalogue.json',{schemaVersion:2,items:rows.map(row=>({...row,revision:snapshot.files.get('bottles/'+row.id+'.json')}))})
  await f.client.commit(snapshot=>[{path:'publication/request.json',expected:snapshot.files.get('publication/request.json'),bytes:null}],'Reset isolated runtime fixture')
  const server=createServer(async(req,res)=>{
    try {
      const chunks=[]; for await(const chunk of req) chunks.push(chunk)
      const response=await mf.dispatchFetch(origin+req.url,{method:req.method,headers:{...req.headers,'Cf-Access-Jwt-Assertion':jwt},...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})})
      res.writeHead(response.status,Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()))
    } catch { res.writeHead(500).end() }
  })
  server.listen(4326,'127.0.0.1'); await once(server,'listening')
  let browser
  const result={checks:[],errors:[],unexpectedRequests:[]}
  try {
    browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})})
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'})
    await context.route('**/*',route=>{
      if(!['localhost','fonts.googleapis.com','fonts.gstatic.com'].includes(new URL(route.request().url()).hostname)) {result.unexpectedRequests.push(route.request().url());return route.abort()}
      return route.continue()
    })
    const page=await context.newPage(); page.setDefaultTimeout(15000)
    page.on('pageerror',error=>result.errors.push(error.message))
    page.on('console',message=>{if(message.type()==='error' && !(message.location().url.endsWith('/_cms/session') && message.text().includes('401'))) result.errors.push(message.text())})
    await page.goto(origin+'/ab-admin-portal/bottles',{waitUntil:'networkidle'})
    await page.getByRole('button',{name:'Öppna redigering',exact:true}).click()
    await page.getByRole('heading',{name:'Flaskor',level:1}).waitFor()
    assert.equal(await page.getByText('Testläge', {exact:true}).count(), 0)
    await page.getByRole('button',{name:'Lägg till flaska',exact:true}).click()
    await page.getByLabel('Destilleri',{exact:true}).fill('Hosted QA')
    await page.getByLabel('Flaska',{exact:true}).fill('Runtime test')
    await page.getByLabel('Pris (kr/cl) *',{exact:true}).fill('42')
    await page.getByLabel('Antal på lager',{exact:true}).fill('7')
    await page.getByRole('button',{name:'Spara',exact:true}).click()
    await page.locator('.cms-bottle-editor').waitFor({state:'detached'})
    await page.getByText('Hosted QA Runtime test sparades.',{exact:true}).waitFor()
    const created=f.value('catalogue.json').items.find(row=>row.name==='Hosted QA Runtime test')
    assert.ok(created); assert.equal(created.metadata.lagerantal,7)
    await page.reload({waitUntil:'networkidle'})
    await page.getByRole('button',{name:`Redigera ${created.name}`,exact:true}).waitFor()
    result.checks.push('Hosted form creates one bottle, retains stock and session after reload')
    await page.screenshot({path:join(out,'cms-desktop.png'),fullPage:false})
    await page.goto(origin+'/ab-admin-portal/news',{waitUntil:'networkidle'})
    await page.getByRole('button',{name:'Lägg till nyhet',exact:true}).click()
    await page.getByLabel('Rubrik',{exact:true}).fill('Hosted QA artikel')
    await page.getByLabel('Datum',{exact:true}).fill('2026-12-01')
    await page.getByLabel('Kort utdrag (visas i listan)',{exact:true}).fill('Ingress åäö')
    await page.locator('.ql-editor').fill('Artikel med privat uppladdad bild.')
    const chooser=page.waitForEvent('filechooser'); await page.locator('.ql-image').click()
    await(await chooser).setFiles(join(process.cwd(),'astro/public/images/news-demo-whisky.png'))
    await page.locator('.ql-editor img[src^="/_cms/media/"]').waitFor()
    await page.getByRole('button',{name:'Spara',exact:true}).click()
    await page.getByLabel('Rubrik',{exact:true}).waitFor({state:'detached'})
    const article=f.value('content/news.json').items.find(item=>item.title==='Hosted QA artikel')
    assert.ok(article); assert.match(article.content,/\/images\/cms\//)
    result.checks.push('Existing rich text editor uploads optimized image through Worker and saves sanitized article')
    await page.setViewportSize({width:390,height:844})
    await page.goto(origin+'/ab-admin-portal/contact',{waitUntil:'networkidle'})
    await page.getByLabel('Ort',{exact:true}).fill('Hosted testort')
    await page.getByRole('button',{name:'Spara',exact:true}).click()
    await page.getByText('Kontaktuppgifterna sparades.').waitFor()
    assert.equal(f.value('content/contact.json').city,'Hosted testort')
    await page.screenshot({path:join(out,'contact-mobile.png'),fullPage:false})
    const publishResponse=page.waitForResponse(response=>new URL(response.url()).pathname==='/_cms/publish' && response.request().method()==='POST')
    await page.getByRole('button',{name:'Publicera ändringar',exact:true}).click()
    await page.locator('#cms-publication-state[data-state="publishing"]').waitFor()
    assert.equal(await page.locator('.cms-workspace-scroll[inert], dialog.cms-publication-splash').count(), 0)
    assert.ok((await publishResponse).ok())
    assert.ok(f.value('publication/request.json').contentCommit)
    assert.equal(await page.locator('.cms-publish-button').isDisabled(),true)
    result.checks.push('Mobile content save and separate publish dispatch show in-progress status and disable duplicate clicks')
    const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}}), publicPage=await noJs.newPage()
    await publicPage.goto(origin+'/dryck',{waitUntil:'networkidle'})
    assert.equal(await publicPage.locator('[data-bottle-id]').count(),183)
    assert.equal(await publicPage.locator('meta[name="robots"]').getAttribute('content'),'noindex, nofollow')
    result.checks.push('Generated catalogue renders 183 public bottles and noindex without JavaScript or GitHub reads')
    assert.deepEqual(result.errors,[]); assert.deepEqual(result.unexpectedRequests,[])
    await writeFile(join(out,'results.json'),JSON.stringify(result,null,2))
    console.log(JSON.stringify({browserChecks:result.checks.length,errors:0,unexpectedRequests:0,artifacts:out}))
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)) }
}
