import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { mkdtempSync,readFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { strToU8,zipSync } from 'fflate'
import { job } from '../shared/model.mjs'

const home=mkdtempSync(join(tmpdir(),'applytrail-browser-'))
const port=process.env.TRAIL_TEST_PORT || '18732'
const host=`http://127.0.0.1:${port}`
const service=fork('server/index.mjs',[],{env:{...process.env,TRAIL_HOME:home,TRAIL_PORT:port,TRAIL_HEADLESS:'1',TRAIL_AI_KEY:'',TRAIL_AI_MODEL:''},silent:true})
const errors=[]
service.stderr.on('data',value=>console.error(value.toString()))
const engine=resolve('extension/engine.js')
const name='林若云'
const browser=await chromium.launch(process.env.TRAIL_BROWSER?{executablePath:process.env.TRAIL_BROWSER}:{channel:'msedge'})
const page=await browser.newPage({viewport:{width:1366,height:860}})
page.setDefaultTimeout(7000)
page.on('pageerror',error=>errors.push(error.message))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
page.on('dialog',dialog=>dialog.accept())
const button=(name,area=page)=>area.getByRole('button',{name,exact:true})
const click=async(name,area=page)=>button(name,area).first().click()
const nav=async name=>page.locator(`nav button[title="${name}"]`).click()
const dialog=page.locator('dialog')
const saved=async()=>{await page.locator('.system-status').getByText('本地保存',{exact:true}).or(page.getByRole('button',{name:'本地保存',exact:true})).first().waitFor();await page.waitForTimeout(160)}
const example=job.parse({id:'example',title:'前端开发实习生',company:'示例实验室',city:'上海',type:'实习',description:'React 与 JavaScript 开发。',requirements:'熟悉 React、Node.js。',url:'https://example.org/jobs/1'})
const fixture=[example,{...example,id:'second',title:'数据实习生',url:'https://example.org/jobs/2'}]
const text='姓名：林若云\n邮箱：lin@example.org\n手机：13800000000\n虚构大学 专业：计算机科学 本科\n求职意向：前端开发\n技能：React、JavaScript、AI、Python'
async function security() {
  assert.equal((await fetch(host+'/api/read',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.org'}})).status,403)
  assert.equal((await fetch(host+'/api/session')).status,405)
  assert.equal((await fetch(host+'/../server/store.mjs')).status,404)
  const session=(await (await fetch(host+'/api/session',{headers:{'x-trail':'workspace'}})).json()).session
  const send=(path,body={},origin=host,token=session)=>fetch(`${host}/api/${path}`,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'x-trail':token},body:JSON.stringify(body)})
  const ext='chrome-extension://'+'a'.repeat(32)
  const code=(await (await send('pair')).json()).code
  const token=(await (await send('connect',{code},ext,'')).json()).token
  assert.ok(token)
  assert.equal((await send('connect',{code},ext,'')).status,403)
  const snapshot=await (await send('profile',{},ext,token)).json()
  assert.equal(snapshot.name,name)
  assert.equal(snapshot.original,undefined)
  assert.equal((await send('read',{},ext,token)).status,403)
  assert.equal((await send('profile',{},ext.replace(/a/g,'b'),token)).status,403)
  await send('disconnect')
  assert.equal((await send('profile',{},ext,token)).status,403)
  console.log('✓ 来源、配对码、权限隔离和撤销配对')
}
async function importFormats() {
  await click('导入简历')
  await dialog.locator('textarea').fill(text)
  await click('本地识别并预览')
  assert.equal(await dialog.locator('input').first().inputValue(),name)
  await click('另存为新版本')
  await saved()
  await page.reload()
  await page.locator('.resume-layout').waitFor()
  assert.equal(await page.locator('.fields input').first().inputValue(),name)
  await click('教育经历')
  assert.equal(await page.locator('.entry input').first().inputValue(),'虚构大学')
  await page.locator('.entry input').nth(3).fill('2023-09')
  await page.locator('.entry input').nth(4).fill('2027-06')
  await saved()
  const pdfPage=await browser.newPage()
  await pdfPage.setContent('<h1>Candidate One</h1><p>demo@example.org</p><p>React, JavaScript, Excel</p>')
  const pdf=await pdfPage.pdf()
  const docx=Buffer.from(zipSync({'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:t>demo@example.org</w:t></w:p></w:document>')}))
  for(const [format,bytes] of [['pdf',pdf],['docx',docx]]) {
    await click('导入简历')
    await dialog.locator('input[type=file]').setInputFiles({name:`resume.${format}`,mimeType:'application/octet-stream',buffer:bytes})
    await page.waitForFunction(()=>document.querySelector('dialog textarea')?.value.includes('demo@example.org') || document.querySelector('dialog .warning'))
    assert.match(await dialog.locator('textarea').inputValue(),/demo@example.org/,await dialog.innerText())
    await click('关闭',dialog)
  }
  await pdfPage.close()
  console.log('✓ 简历识别、PDF、DOCX、编辑与重载')
}
async function flow() {
  await page.route('**/api/search',route=>{
    const params=route.request().postDataJSON()
    return route.fulfill({json:{items:fixture,at:new Date().toISOString(),status:[{source:'tencent',scanned:2,count:2,more:false}],plan:{...params,locations:[],excluded:[],keyword:'前端'}}})
  })
  await nav('发现岗位')
  await page.getByLabel('搜索岗位').fill('前端')
  await click('搜索')
  await page.locator('.job-card').first().waitFor()
  await click('订阅搜索')
  await page.locator('.job-card').first().getByTitle('收藏岗位').click()
  await click('对比',page.locator('.job-card').first())
  await click('对比',page.locator('.job-card').last())
  await click('对比岗位')
  assert.equal(await dialog.locator('article').count(),2)
  await click('关闭',dialog)
  await click('清空对比')
  await click('匹配分析')
  await page.getByText('匹配证据',{exact:true}).waitFor()
  await click('申请材料')
  await click('本地起草')
  assert.match(await page.locator('.detail textarea').inputValue(),/示例实验室/)
  await click('保存材料')
  await saved()
  await nav('搜索订阅')
  await click('检查更新')
  await page.getByText('本次新增 0').waitFor()
  await nav('投递看板')
  await click('列表视图')
  await page.locator('.board-line select').selectOption({label:'面试'})
  await click('添加跟进')
  await click('保存日程')
  await saved()
  await nav('跟进日历')
  await page.locator('.task').first().waitFor()
  const calendar=page.waitForEvent('download')
  await click('导出待办')
  assert.match(readFileSync(await (await calendar).path(),'utf8'),/BEGIN:VALARM/)
  await click('完成待办')
  await saved()
  await nav('投递看板')
  await page.locator('.kanban article').first().click()
  await click('申请材料',dialog)
  assert.match(await dialog.locator('textarea').inputValue(),/示例实验室/)
  await click('关闭',dialog)
  await page.locator('input[type=file]').setInputFiles({name:'jobs.csv',mimeType:'text/csv',buffer:Buffer.from('company,job_title,location,job_url,status,notes\r\n示例实验室,前端开发实习生,上海,https://example.org/jobs/1,Pending,重复\r\n测试公司,数据分析,武汉,https://example.org/jobs/3,Applied,"多行\n笔记"')})
  await page.waitForFunction(()=>document.querySelectorAll('.kanban article').length===2)
  const csv=page.waitForEvent('download')
  await click('导出 CSV')
  assert.match(readFileSync(await (await csv).path(),'utf8'),/多行\n笔记/)
  await click('添加岗位')
  await dialog.locator('input').first().fill('手动公司')
  await dialog.locator('input').nth(1).fill('数据工程师')
  await click('保存到看板')
  await saved()
  await nav('偏好设置')
  const backup=page.waitForEvent('download')
  await click('导出备份')
  const file=await (await backup).path()
  const state=JSON.parse(readFileSync(file,'utf8'))
  assert.equal(state.jobs.length,3)
  assert.equal(state.jobs.find(item=>item.id==='example').stage,'面试')
  assert.equal(state.events[0].done,true)
  await click('恢复备份')
  await dialog.locator('input[type=file]').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))})
  await click('确认恢复')
  await saved()
  await page.reload()
  await page.getByText(/3 条岗位 · 2 份简历/).waitFor()
  console.log('✓ 搜索、订阅、收藏、对比、申请材料、跟进、CSV 去重、日历、备份恢复')
}
async function campusFlow() {
  await nav('校招库')
  const tabs=page.locator('.campus-tabs button')
  await tabs.nth(3).click()
  await page.locator('.portal').first().waitFor()
  await tabs.first().click()
  await page.getByText('准备你的校招库').waitFor()
  const xml=rows=>strToU8(`<worksheet xmlns:r="urn:rels"><sheetData>${rows.map((cells,index)=>`<row>${cells.map((value,column)=>`<c r="${String.fromCharCode(65+column)}${index+1}" t="inlineStr"><is><t>${value}</t></is></c>`).join('')}</row>`).join('')}</sheetData><hyperlinks><hyperlink ref="F3" r:id="link1"/></hyperlinks></worksheet>`)
  const archive=zipSync({
    'xl/worksheets/sheet1.xml':xml([['校招表'],['公司名称','招聘岗位','招聘对象','批次','工作地点','网申状态','更新时间'],['海岛示例','前端开发、交互设计','2027届 本科及以上','秋招','上海','去申请',new Date().toISOString().slice(0,10)]]),
    'xl/worksheets/_rels/sheet1.xml.rels':strToU8('<Relationships><Relationship Id="link1" Target="https://example.org/campus"/></Relationships>'),
    'xl/worksheets/sheet2.xml':xml([['内推汇总'],['公司名称','内推码'],['海岛示例','【内推码】MOCK07']])
  })
  const upload=async(name,buffer)=>{
    await click('更新与导入')
    await dialog.locator('input[type=file]').setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)})
    await button('确认合并到校招库',dialog).waitFor()
  }
  await upload('intake.xlsx',archive)
  assert.match(await dialog.innerText(),/新增公告 1 条、内推 1 项/)
  await click('确认合并到校招库')
  await page.locator('.notice-main').first().waitFor()
  await upload('intake.csv','公司名称,内推码\r\n海岛示例,MOCK07')
  assert.match(await dialog.innerText(),/新增公告 0 条、内推 0 项/)
  await click('关闭',dialog)
  await page.reload()
  await page.locator('.notice-main').first().waitFor()
  await tabs.nth(2).click()
  await page.getByText('MOCK07').waitFor()
  await page.locator('.employer .link').click()
  await page.locator('.notice-main').first().waitFor()
  await click('返回列表')
  await tabs.nth(1).click()
  await page.locator('button.employer').first().click()
  await page.getByLabel('毕业届别').selectOption('2027届')
  await page.locator('.notice-main').click()
  await dialog.getByText('MOCK07').waitFor()
  await dialog.locator('.direction-picker summary').click()
  await click('前端开发',dialog)
  await click('按此岗查看',dialog)
  await dialog.getByRole('heading',{name:'前端开发',exact:true}).waitFor()
  assert.equal(await dialog.getByTitle('投递入口').getAttribute('href'),'https://example.org/campus')
  await dialog.getByTitle('收藏岗位').click()
  await saved()
  await click('开始网申',dialog)
  await dialog.getByText('MOCK07').waitFor()
  await click('关闭',dialog)
  await nav('投递看板')
  await page.reload()
  await page.locator('.kanban').getByText('海岛示例',{exact:false}).first().waitFor()
  assert.doesNotMatch(readFileSync(join(home,'workspace.json'),'utf8'),/MOCK07/)
  await nav('智能选岗')
  await click('校招库',page.locator('.task-mode'))
  await page.getByPlaceholder('上海的产品实习，不要游戏').fill('前端')
  await click('生成候选清单')
  await page.locator('.shortlist-layout article').first().waitFor()
  assert.equal(await page.locator('.shortlist-layout article input').first().isChecked(),false)
  console.log('✓ 校招库跨表 XLSX、CSV 去重预览、内推关联、单岗收藏、重载与离线选岗')
}
async function autoForm() {
  await nav('网申助手')
  await click('练习填表')
  await page.getByText('本地练习',{exact:true}).waitFor({timeout:20000})
  await click('扫描表单')
  await page.locator('.preview-row').first().waitFor()
  assert.equal(await page.locator('.preview-row').count(),18)
  assert.equal(await page.locator('.preview-row.checked').count(),8)
  await click('确认填写 8 项')
  await page.getByText(/已回读核对 8 项/).waitFor()
  await click('撤销填写')
  await page.getByText(/已撤回 8 项/).waitFor()
  await click('扫描表单')
  await button('确认填写 8 项').waitFor()
  console.log('✓ 独立网申窗口：18 项识别，8 项填写、回读、撤销、再次扫描')
}
async function safeguards() {
  const form=await browser.newPage()
  await form.goto(host+'/practice.html')
  await form.setContent(`<h1>邀请测试</h1><form><label>姓名<input id="name"></label><label>邮箱<input type="email" value="old@example.org"></label><label>身份证号<input></label><label>登录密码<input type="password"></label><label>手机号<input id="phone"></label><label>姓名<input hidden></label><label>同意隐私政策<input type="checkbox"></label><label>证件照<input type="file"></label><label>学校<input id="school1"></label><label>学校<input id="school2"></label><fieldset><legend>学历</legend><label><input name="degree" type="radio">本科</label><label><input name="degree" type="radio">硕士</label></fieldset><button>提交</button></form>`)
  await form.evaluate(readFileSync(engine,'utf8'))
  const report=await form.evaluate(async()=>{
    const loginProtected=window.applyTrail.scan().every(row=>row.locked)
    document.querySelector('[type=password]').remove()
    let submitted=false
    document.querySelector('form').onsubmit=event=>{event.preventDefault();submitted=true}
    const resume={name:'测试',email:'demo@example.org',phone:'13800000000',education:[{org:'甲校',degree:'硕士'},{org:'乙校'}]}
    const scan=window.applyTrail.scan()
    const records=window.applyTrail.plan(scan,resume).filter(row=>row.selected)
    document.getElementById('phone').value='手工写入'
    const result=await window.applyTrail.fill(records)
    const school=document.getElementById('school2').value
    const radio=document.querySelectorAll('[type=radio]')[1].checked
    document.getElementById('name').value='手工修正'
    const undone=window.applyTrail.undo()
    return {loginProtected,submitted,locked:scan.filter(row=>row.locked).length,ok:result.filter(row=>row.ok).length,school,radio,undone,phone:document.getElementById('phone').value,name:document.getElementById('name').value,email:document.querySelector('input[type=email]').value}
  })
  assert.deepEqual(report,{loginProtected:true,submitted:false,locked:3,ok:4,school:'乙校',radio:true,undone:3,phone:'手工写入',name:'手工修正',email:'old@example.org'})
  console.log('✓ 保护敏感字段、原值和手工修正，多段教育、单选、无自动提交')
}
try {
  if(service.exitCode===null && !service.stdout.readableLength)await new Promise((resolve,reject)=>{service.stdout.once('data',resolve);service.once('exit',()=>reject(Error('测试服务未启动')))})
  await page.goto(host+'/#resumes')
  await importFormats()
  await security()
  await flow()
  await autoForm()
  await safeguards()
  await campusFlow()
  await page.setViewportSize({width:390,height:844})
  for(const name of ['discover','campus','shortlist','assistant','calendar','board','resumes','settings','watches']) {
    await page.goto(`${host}/#${name}`)
    await page.waitForTimeout(300)
    assert.ok(await page.evaluate(()=>document.querySelector('main').scrollWidth<=innerWidth),`${name} 移动端横向溢出`)
  }
  assert.deepEqual(errors,[])
  console.log('✓ 九个页面移动端无横向溢出，无页面异常')
}catch(error){
  console.error(errors,(await page.locator('body').innerText()).slice(-600))
  await page.screenshot({path:join(home,'error.png')})
  console.error(home)
  throw error
}finally{
  await browser.close()
  service.kill()
}
