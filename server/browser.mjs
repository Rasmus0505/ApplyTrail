import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

const engine=readFileSync(fileURLToPath(new URL('../extension/engine.js',import.meta.url)),'utf8')
const record=z.object({index:z.number().int().nonnegative(),label:z.string().max(140),revision:z.string().uuid(),value:z.string().max(40000)})
let browser,context,active,scanned,launching
const worlds=new WeakMap()

async function isolated(page,action,input,reset=false) {
  let target=worlds.get(page)
  if(!target) {
    const client=await context.newCDPSession(page)
    target={client}
    worlds.set(page,target)
  }
  const {client}=target
  if(reset || !target.contextId) {
    const {frameTree}=await client.send('Page.getFrameTree')
    const {executionContextId}=await client.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'ApplyTrail'})
    target.contextId=executionContextId
    const load=await client.send('Runtime.evaluate',{contextId:target.contextId,expression:engine})
    if(load.exceptionDetails)throw Error('当前页面无法扫描')
  }
  const response=await client.send('Runtime.callFunctionOn',{
    executionContextId:target.contextId,
    functionDeclaration:'function(action, input, url) { if (location.href !== url) throw Error("navigation"); return globalThis.applyTrail[action](input) }',
    arguments:[{value:action},{value:input??null},{value:page.url()}],awaitPromise:true,returnByValue:true
  }).catch(()=>{throw Error('页面已变化，请重新扫描')})
  if(response.exceptionDetails)throw Error('无法读取当前页面，请重新扫描')
  return response.result.value
}

async function launch() {
  const options={headless:process.env.TRAIL_HEADLESS==='1',args:['--no-first-run','--no-default-browser-check']}
  const choices=process.env.TRAIL_BROWSER?[{executablePath:process.env.TRAIL_BROWSER}]:[{channel:'msedge'},{channel:'chrome'},{}]
  for(const channel of choices) {
    try {browser=await chromium.launch({...options,...channel});break} catch {}
  }
  if(!browser?.isConnected()) throw Error('未找到 Edge / Chrome。请先安装浏览器，或使用扩展模式。')
  browser.on('disconnected',()=>{context=null;active=null;scanned=null})
  context=await browser.newContext({viewport:null,acceptDownloads:false})
  context.on('page',page=>{
    active=page
    page.on('close',()=>{if(active===page) active=context?.pages().at(-1)})
  })
}
export function allowed(value,origin) {
  const url=new URL(value)
  if(url.href===`${origin}/practice.html`) return true
  return url.protocol==='https:' && !url.username && !url.password && !url.port && /\.[a-z]{2,}$/i.test(url.hostname) && !/\.(local|localhost|internal|lan|home)$/i.test(url.hostname)
}
async function current() {
  if(!context) throw Error('专用浏览器已关闭，请重新打开')
  for(const page of context.pages()) {
    if(await page.evaluate(()=>document.visibilityState==='visible').catch(()=>false)) return page
  }
  if (!active || active.isClosed()) throw Error('请重新打开专用浏览器')
  return active
}
export async function browserAction(body,origin) {
  if(body.action==='open') {
    const url=body.practice?`${origin}/practice.html`:body.url
    if(!allowed(url,origin)) throw Error('仅支持 HTTPS 招聘网址')
    if(!context) {
      launching ??= launch().finally(()=>{launching=null})
      await launching
    }
    scanned=null
    const page=await context.newPage()
    await page.goto(url,{waitUntil:'commit',timeout:20000}).catch(()=>{throw Error('招聘页未能打开，请检查网络或改用扩展')})
    await page.bringToFront()
    return {url}
  }
  const page=await current()
  const url=page.url()
  if(!allowed(url,origin)) throw Error('请先切换到网申表单页')
  if(body.action==='focus') {await page.bringToFront();return {url}}
  if(body.action==='scan' || body.action==='capture') {
    if(body.action==='capture') return isolated(page,'capture',null,true)
    const rows=await isolated(page,'scan',null,true)
    scanned={page,url}
    return {url,rows}
  }
  if(scanned?.page!==page || scanned.url!==url || body.url!==url) throw Error('标签页或地址已变化，请重新扫描')
  if(body.action==='undo') return {count:await isolated(page,'undo')}
  if(body.action==='fill') {
    const records=z.array(record).min(1).max(300).parse(body.records)
    const results=await isolated(page,'fill',records)
    return {results}
  }
  throw Error('不支持此操作')
}
export async function closeBrowser() {await browser?.close()}
