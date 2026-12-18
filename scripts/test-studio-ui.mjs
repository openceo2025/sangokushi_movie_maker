// Optional real browser regression. Build web first; no real accounts or remote requests.
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.SMOKE_PLAYWRIGHT || 'playwright')
const root=path.resolve('web/dist')
const server=createServer(async(req,res)=>{
  try{
    const name=new URL(req.url,'http://localhost').pathname
    const filename=path.resolve(root,'.'+(name==='/'?'/index.html':name))
    if (!filename.startsWith(root+path.sep)) {res.writeHead(404).end();return}
    const content=await readFile(filename)
    res.setHeader('content-type',filename.endsWith('.js')?'application/javascript':filename.endsWith('.css')?'text/css':'text/html; charset=utf-8')
    res.end(content)
  }catch{res.writeHead(404).end()}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({executablePath:process.env.SMOKE_CHROMIUM || undefined,headless:true,args:['--disable-gpu']})
const shotDir=process.env.SMOKE_SHOTS
if(shotDir)await mkdir(shotDir,{recursive:true})
const image=async(p,name)=>{if(shotDir)await p.screenshot({path:path.join(shotDir,name+'.png')})}
const errors=[], outside=[], api=[]
const view=async(options={})=>{
  const ctx=await browser.newContext({locale:'ja-JP',...options})
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    const url=route.request().url()
    if(url.startsWith('http') && !url.startsWith(origin+'/')){outside.push(url);return route.abort()}
    if(url.startsWith(origin+'/api/')){api.push(url);return route.abort()}
    return route.continue()
  })
  return {p,ctx}
}
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const goto=async p=>{await p.goto(origin);await btn(p,'見本を再生').waitFor()}
const readStore=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('skm.projects.v1')||'{}'))
const onlyProject=async p=>Object.values(await readStore(p))[0]
const noOverflow=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
async function separated(p){
 const okay=await p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect()
    const over=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
    return over(rect('.screen-transport'),rect('.screen-stage .caption-band'))<.1 && over(rect('.screen-head'),rect('.screen-stage .badge.left'))<.1
 })
 assert.ok(okay,'screen controls overlapped map labels/subtitles')
}
async function fullScreening(){
 const {p,ctx}=await view({viewport:{width:1200,height:760}})
 await goto(p);await image(p,'atlas-home-desktop')
 await btn(p,'見本を再生').click()
 await p.getByText('一通の書簡',{exact:true}).waitFor()
 await p.getByText('渡し場の会談',{exact:true}).waitFor({timeout:15000})
 await p.waitForFunction(()=>document.querySelector('.relation-icon .label')?.textContent==='信頼')
 await separated(p);await p.mouse.move(70,15);await image(p,'atlas-screening')
 await p.getByText('開かれた市',{exact:true}).waitFor({timeout:15000})
 await btn(p,'最初から再生').waitFor({timeout:15000})
 assert.equal(await p.locator('.screen-clock').innerText(),'0:18 / 0:18')
 await btn(p,'最初から再生').click();await p.getByText('一通の書簡',{exact:true}).waitFor()
 await btn(p,'一時停止').click()
 const bar=p.getByRole('slider',{name:'上映位置'})
 await bar.focus();await bar.press('End');await btn(p,'最初から再生').waitFor()
 await bar.press('Home');assert.equal(await bar.getAttribute('aria-valuenow'),'0')
 await bar.press('Escape');await btn(p,'見本を再生').waitFor()
 assert.deepEqual(await readStore(p),{});await ctx.close()
}
async function mobileJourney(){
 const {p,ctx}=await view({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 await goto(p);await noOverflow(p);await image(p,'atlas-home-phone')
 await btn(p,'見本を再生').tap()
 await p.getByRole('slider',{name:'上映位置'}).waitFor()
 await separated(p)
 const r=await p.locator('.screen-bar').boundingBox()
 await p.touchscreen.tap(r.x+r.width/2,r.y+r.height*.63)
 assert.ok(Number(await p.locator('.screen-bar').getAttribute('aria-valuenow'))>10)
 await p.getByText('渡し場の会談',{exact:true}).waitFor()
 await btn(p,'見本をコピーして編集').tap();await btn(p,'ゲストとして続ける').tap()
 await p.getByRole('textbox',{name:'作品名'}).waitFor()
 assert.equal(Object.keys(await readStore(p)).length,1)
 await noOverflow(p)
 const title=p.getByRole('textbox',{name:'作品名'})
 assert.equal(await title.inputValue(),'三国の渡し場のコピー')
 await p.locator('.clip.caption').nth(1).tap()
 let txt=p.locator('textarea')
 await txt.fill('架空テスト：二人の書簡')
 await p.locator('.stage .caption-band').filter({hasText:'架空テスト：二人の書簡'}).waitFor()
 await title.fill('編集直後も残る')
 await btn(p,'もどる').tap()
 await p.getByText('編集直後も残る',{exact:true}).waitFor()
 assert.equal((await onlyProject(p)).captions[1].text,'架空テスト：二人の書簡')
 await p.reload();await btn(p,'編集').tap()
 const rail=p.getByRole('slider',{name:'編集位置'})
 await rail.focus();await rail.press('End');assert.equal(await rail.getAttribute('aria-valuenow'),'18')
 await rail.press('Home');await rail.press('ArrowRight');assert.equal(await rail.getAttribute('aria-valuenow'),'2')
 const editRect=await rail.boundingBox()
 await p.touchscreen.tap(editRect.x+editRect.width*.355,editRect.y+editRect.height*.4)
 assert.equal(await rail.getAttribute('aria-valuenow'),'7')
 await btn(p,'出来事を置く').tap();await p.getByRole('button',{name:'❗'}).tap()
 await p.getByPlaceholder('出来事の名前（例：北部での価格競争）').fill('架空の市')
 await p.locator('.inspector').getByRole('button',{name:'閉じる'}).tap()
 await btn(p,'共有').tap();await p.getByText(/ゲストではリンクを発行できません/).waitFor();await btn(p,'閉じる').tap()
 await p.locator('textarea').fill('会談の字幕を同じ位置で変更')
 await p.locator('.stage .caption-band').filter({hasText:'会談の字幕を同じ位置で変更'}).waitFor()
 const cursorBefore=await rail.getAttribute('aria-valuenow')
 await btn(p,'全画面で再生').tap();await p.getByRole('button',{name:'一時停止'}).tap();await separated(p);await btn(p,'閉じる').tap()
 assert.equal(await rail.getAttribute('aria-valuenow'),cursorBefore)
 const downloadPromise=p.waitForEvent('download')
 await btn(p,'バックアップ').tap()
 const d=await downloadPromise
 const backup=JSON.parse(await readFile(await d.path(),'utf8'))
 assert.equal(backup.project.title,'編集直後も残る');assert.equal(backup.project.events.at(-1).label,'架空の市')
 await btn(p,'もどる').tap()
 await p.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))})
 await p.getByRole('status').filter({hasText:'読み込みました'}).waitFor()
 assert.equal(Object.keys(await readStore(p)).length,2)
 await p.locator('.shelf-row').first().getByRole('button',{name:'編集',exact:true}).tap()
 await p.setViewportSize({width:1280,height:770})
 await p.locator('.clip.caption').nth(1).click()
 await image(p,'atlas-edit-desktop')
 await p.setViewportSize({width:568,height:320});await noOverflow(p)
 assert.ok((await p.locator('.sheet').boundingBox()).height>100)
 await p.setViewportSize({width:320,height:568});await noOverflow(p)
 await btn(p,'国').scrollIntoViewIfNeeded();await btn(p,'国').click()
 await p.setViewportSize({width:390,height:844})
 await btn(p,'時代・字幕').click();await image(p,'atlas-edit-phone')
 await p.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='skm.projects.v1')throw new DOMException('Quota','QuotaExceededError');return original.call(this,k,v)}})
 await title.fill('容量不足を検出する')
 await p.getByText('保存失敗',{exact:true}).waitFor()
 await btn(p,'もどる').click()
 assert.equal(await title.inputValue(),'容量不足を検出する')
 const oldSnapshot=await readStore(p)
 const rescuePromise=p.waitForEvent('download');await btn(p,'バックアップ').tap()
 const rescue=JSON.parse(await readFile(await (await rescuePromise).path(),'utf8'))
 assert.equal(rescue.project.title,'容量不足を検出する')
 assert.deepEqual(await readStore(p),oldSnapshot)
 // Deliberately use a *second* clean tab so the unsaved work stays open and recoverable.
 const second=await ctx.newPage()
 await second.goto(origin)
 await second.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='skm.projects.v1')throw new DOMException('Quota','QuotaExceededError');return original.call(this,k,v)}})
 await second.locator('input[type=file]').setInputFiles({name:'rescue.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(rescue))})
 await second.getByRole('status').filter({hasText:'保存できませんでした'}).waitFor()
 assert.deepEqual(await readStore(second),oldSnapshot)
 await ctx.close()
}
async function mockedSharing(){
 // Only this disposable localhost context has a fake identity and synthetic API.
 const {p,ctx}=await view({viewport:{width:1100,height:720}})
 const posts=[], media=new Map();let shared
 await p.route(origin+'/api/**',async route=>{
   const req=route.request(),pathname=new URL(req.url()).pathname
   if(req.method()==='POST'){
     assert.equal(req.headers().authorization,'Bearer synthetic-test-only');posts.push(pathname)
     const body=req.postDataJSON()
     if(pathname==='/api/upload'){
       const url='/test-media/'+media.size+'.png';media.set(url,Buffer.from(body.dataUrl.split(',')[1],'base64'))
       return route.fulfill({json:{url}})
     }
     assert.equal(pathname,'/api/share');shared=body.project;return route.fulfill({json:{id:'test-view'}})
   }
   assert.equal(pathname,'/api/project/test-view');return route.fulfill({json:{project:shared}})
 })
 await p.route(origin+'/test-media/**',route=>route.fulfill({contentType:'image/png',body:media.get(new URL(route.request().url()).pathname)}))
 await goto(p);await btn(p,'コピーして編集').click();await btn(p,'ゲストとして続ける').click()
 await btn(p,'もどる').click()
 await p.evaluate(()=>localStorage.setItem('skm.account',JSON.stringify({sub:'synthetic',name:'検証',email:'',picture:'',token:'synthetic-test-only'})))
 await p.reload();await btn(p,'編集').click()
 await btn(p,'共有').click();await btn(p,'リンクを発行').waitFor();assert.deepEqual(posts,[])
 await btn(p,'閉じる').click();assert.deepEqual(posts,[])
 await btn(p,'共有').click();await btn(p,'リンクを発行').click()
 const urlBox=p.locator('.modal input[readonly]');await urlBox.waitFor()
 const link=await urlBox.inputValue()
 assert.equal(link,origin+'/#/p/test-view')
 assert.deepEqual(posts,['/api/upload','/api/upload','/api/share'])
 assert.ok(shared.warlords.every(w=>w.icon.startsWith('/test-media/')))
 // Anonymous playback through the same actual hash route with the simulated shared snapshot.
 await p.evaluate(()=>localStorage.removeItem('skm.account'))
 await p.goto(link);await p.reload();await p.locator('.screen-stage').waitFor()
 await p.waitForFunction(()=>[...document.querySelectorAll('.screen-stage .avatar img')].length===2 && [...document.querySelectorAll('.screen-stage .avatar img')].every(i=>i.complete && i.naturalWidth))
 await btn(p,'コピーして編集').click();await btn(p,'ゲストとして続ける').click();await p.getByRole('textbox',{name:'作品名'}).waitFor()
 assert.equal(Object.keys(await readStore(p)).length,2)
 await ctx.close()
}
async function cleanEvidence(){
 if(!shotDir)return
 const {p,ctx}=await view({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 await goto(p);await btn(p,'コピーして編集').tap();await btn(p,'ゲストとして続ける').tap()
 const clip=p.locator('.clip.caption').nth(1)
 await clip.tap()
 await image(p,'atlas-editor')
 await p.setViewportSize({width:1280,height:760});await image(p,'atlas-editor-wide')
 await ctx.close()
}
async function offline(){
 const file=process.env.SMOKE_HTML
 if(!file)return
 const {p,ctx}=await view({viewport:{width:390,height:844}})
 await ctx.setOffline(true);await p.goto(pathToFileURL(path.resolve(file)).href)
 await btn(p,'見本を再生').click();await btn(p,'見本をコピーして編集').click();await btn(p,'ゲストとして続ける').click()
 await p.getByRole('textbox',{name:'作品名'}).fill('オフライン確認');await btn(p,'もどる').click()
 await p.getByText('オフライン確認',{exact:true}).waitFor();await ctx.close()
}
try{await Promise.all([fullScreening(),mobileJourney(),offline(),cleanEvidence(),mockedSharing()]);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);assert.deepEqual(api,[])
 console.log('PASS: desktop/mobile, 18s actual screening+replay, read-only demo, rotated scrub, guest copy, scene editing, immediate-leave persistence, event placement, JSON round-trip, full local storage, responsive layout and optional offline HTML. Local share API doubles only; no remote requests.')}
finally{await browser.close();await new Promise(r=>server.close(r))}
