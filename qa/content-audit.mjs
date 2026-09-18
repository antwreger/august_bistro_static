import fs from 'node:fs/promises'
import {createRequire} from 'node:module'
import {base,out,mockApi,fixture} from './browser-audit.mjs'
const require=createRequire('/private/tmp/august-qa-tools/package.json')
const {chromium}=require('playwright')
const browser=await chromium.launch({headless:true})
const results=[]
async function check(name,options,fn){
 const c=await browser.newContext({viewport:{width:390,height:844}});await mockApi(c,options);const p=await c.newPage();p.setDefaultTimeout(5000)
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 try{results.push({name,...await fn(p),errors})}catch(e){results.push({name,testError:e.message,errors})}
 await c.close()
}
await check('Seed hours lines plus extraLines lose standard opening times',{hours:{lines:['Monday 16:00–22:00','Friday 16:00–23:00'],extraLines:['Holiday exception']}},async p=>{
 await p.goto(base,{waitUntil:'networkidle'});return {displayed:await p.locator('.hours').innerText()}
})
await check('Malformed menu content crashes page',{menu:[{title:'Broken section',items:null}]},async p=>{
 await p.goto(base+'/meny',{waitUntil:'networkidle'});return {body:await p.locator('#root').innerText()}
})
await check('Long rich-text URL clipped',{news:[{...fixture.news[0],content:'<p><a href="https://example.invalid">https://example.invalid/'+ 'longpath'.repeat(20)+'</a></p>'}]},async p=>{
 await p.goto(base+'/news/0',{waitUntil:'networkidle'})
 await p.screenshot({path:out+'/screenshots/long-article-link.png'})
 return p.locator('.blob-rich-text-content').evaluate(e=>({width:e.clientWidth,scrollWidth:e.scrollWidth,overflow:getComputedStyle(e).overflowX,wordBreak:getComputedStyle(e).wordBreak}))
})
await check('Quill bullet formatting lost during sanitization',{},async p=>{
 await p.goto(base,{waitUntil:'networkidle'})
 return p.evaluate(async()=>{const {sanitizeRichTextHtml}=await import('/src/utils/sanitizeHtml.js');const input='<ol><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>Bullet point</li></ol>';return {input,output:sanitizeRichTextHtml(input)}})
})
await check('Navigation hash target',{},async p=>{
 await p.goto(base+'/meny#dynamic-menu',{waitUntil:'networkidle'});return p.locator('#dynamic-menu').evaluate(e=>({targetTop:e.getBoundingClientRect().top,headerBottom:document.querySelector('header').getBoundingClientRect().bottom}))
})
await fs.writeFile(out+'/content-results.json',JSON.stringify(results,null,2))
console.log(JSON.stringify(results,null,2));await browser.close()
