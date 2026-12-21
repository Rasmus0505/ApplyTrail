import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { fork } from 'node:child_process'
import { resolve,join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync } from 'node:fs'

const origin='http://127.0.0.1:18691'
const home=mkdtempSync(join(tmpdir(),'applytrail-extension-'))
const extension=resolve('extension')
const service=fork('server/index.mjs',[],{env:{...process.env,TRAIL_HOME:home,TRAIL_PORT:'18691',TRAIL_HEADLESS:'1'},silent:true})
let context
try {
  await new Promise((resolve,reject)=>{service.stdout.once('data',resolve);service.once('exit',()=>reject(Error('默认端口已被占用，请关闭工作台后运行扩展测试')))})
  const session=(await (await fetch(origin+'/api/session',{headers:{'x-trail':'workspace'}})).json()).session
  const api=async(path,body={})=>(await fetch(`${origin}/api/${path}`,{method:'POST',headers:{Origin:origin,'content-type':'application/json','x-trail':session},body:JSON.stringify(body)})).json()
  const state=await api('read')
  Object.assign(state.data.profiles[0],{name:'扩展测试',phone:'13800000000',email:'test@example.org'})
  await api('save',state)
  const {code}=await api('pair')
  context=await chromium.launchPersistentContext('',{executablePath:process.env.TRAIL_BROWSER || chromium.executablePath(),headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]})
  const tab=context.pages()[0]
  await tab.goto('chrome://extensions/')
  const id=await tab.locator('extensions-item').first().getAttribute('id',{timeout:5000})
  const popup=await context.newPage()
  popup.setDefaultTimeout(5000)
  popup.on('console',message=>{if(message.type()==='error')console.log(message.text())})
  await popup.goto(`chrome-extension://${id}/popup.html`)
  await popup.locator('#code').fill(code)
  await popup.locator('#connect').click()
  await popup.locator('#scan').waitFor()
  await tab.goto(origin+'/practice.html')
  await tab.bringToFront()
  const click=selector=>popup.evaluate(id=>document.querySelector(id).click(),selector)
  await click('#scan')
  await popup.locator('#fill').waitFor()
  assert.equal(await popup.locator('.row input:checked').count(),3)
  await click('#fill')
  await popup.getByText(/已核对 3 项/).waitFor()
  assert.equal(await tab.locator('input[name=name]').inputValue(),'扩展测试')
  await click('#undo')
  await popup.getByText(/已撤销 3 项/).waitFor()
  assert.equal(await tab.locator('input[name=name]').inputValue(),'')
  await click('#clip')
  await popup.locator('#company').waitFor()
  await popup.evaluate(()=>{document.querySelector('#company').value='练习公司';document.querySelector('#bookmark').click()})
  await popup.getByText('已加入投递看板').waitFor()
  const saved=await api('read')
  assert.equal(saved.data.jobs[0].company,'练习公司')
  assert.equal(saved.data.jobs[0].stage,'已收藏')
  console.log('✓ Chromium 扩展：加载、配对、扫描、预览、写入、撤销、收录到看板')
}catch(error){
  if(context)for(const page of context.pages())if(page.url().startsWith('chrome-extension:'))console.error(await page.locator('body').innerText())
  throw error
}finally{
  await context?.close()
  service.kill()
}
