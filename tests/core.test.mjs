import test from 'node:test'
import assert from 'node:assert/strict'
import { initial,profile,job,identity,workspace } from '../shared/model.mjs'
import { draftFor,assess,keywords,yearsOf } from '../shared/agent.mjs'
import { searchPlan } from '../server/jobs.mjs'
import { shortlist } from '../server/shortlist.mjs'
import { allowed } from '../server/browser.mjs'
import { aiSettings,generate } from '../server/ai.mjs'
import { createServer } from 'node:http'
import { mkdtempSync,existsSync,readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const resume=profile.parse({id:'demo',label:'模拟简历',name:'测试用户',email:'test@example.org',phone:'13800000000',cities:'上海',work:[{org:'测试项目',detail:'用 SQL 做数据分析。'}],education:[{degree:'本科'}]})
const position=job.parse({id:'example',company:'测试有限公司',title:'产品实习',city:'北京',requirements:'硕士，三年以上工作经验。熟悉 SQL 和 Java，掌握数据分析。'})

test('首次启动没有植入求职者资料或模拟岗位',()=>{
  const state=initial()
  assert.equal(state.profiles[0].name,'')
  assert.deepEqual(state.jobs,[])
  assert.throws(()=>workspace.parse({...state,jobs:[position,position]}))
  assert.throws(()=>workspace.parse({...state,active:'missing'}))
})
test('拒绝不安全链接与敏感地址，保留真实职位编号',()=>{
  for(const url of ['data:text/html,1','javascript:alert(1)','file:///C:/','https://user:pass@example.org']) assert.throws(()=>job.parse({...position,url}))
  assert.equal(allowed('https://localhost/','http://127.0.0.1'),false)
  assert.equal(allowed('https://127.0.0.1/','http://127.0.0.1'),false)
  assert.equal(allowed('https://hr.163.com/job-detail.html?id=123',''),true)
  assert.equal(identity({url:'https://example.org?utm_medium=feed&id=1'}),identity({url:'https://example.org/?id=1'}))
  assert.notEqual(identity({url:'https://example.org/?id=1'}),identity({url:'https://example.org/?id=2'}))
})
test('理解城市、排除词、实习和筛选覆盖',()=>{
  const plan=searchPlan({query:'帮我找上海的产品实习，不要游戏'})
  assert.deepEqual([plan.locations,plan.keyword,plan.type,plan.excluded],[['上海'],'产品','实习',['游戏']])
  assert.equal(searchPlan({query:'北京推荐算法实习'}).keyword,'推荐算法')
  assert.equal(searchPlan({query:'上海实习',type:'校招'}).type,'校招')
  assert.deepEqual(searchPlan({query:'腾讯深圳产品实习'}).sources,['tencent'])
  assert.equal(searchPlan({query:'Figma full-stack'}).keyword,'full-stack')
  assert.throws(()=>searchPlan({sources:['other']}))
})
test('技能边界不误判 AI、Java 和 Go，识别同义词',()=>{
  assert.deepEqual(keywords('Golang, JavaScript, email, 智能体, 人工智能').sort(),['Go','JavaScript','Agent','AI'].sort())
  assert.equal(yearsOf('三年以上工作经验'),'3')
  assert.equal(yearsOf('2027年毕业'),'')
})
test('缺少证据时不虚构分数，匹配时给出原句和风险',()=>{
  assert.equal(assess(position,initial().profiles[0]).ratio,null)
  const info=assess(position,resume)
  assert.equal(info.ratio,67)
  assert.equal(info.matches[0].quote,'用 SQL 做数据分析')
  assert.equal(info.flags.length,3)
  assert.equal(info.missing[0].skill,'Java')
  assert.match(draftFor(position,resume,'draft'),/用 SQL 做数据分析/)
  assert.doesNotMatch(draftFor(position,resume,'draft'),/熟练掌握 Java/)
  assert.match(draftFor(position,resume,'interview'),/反问/)
})
test('临时模型接口不发送联系方式、原文和私人笔记',async()=>{
  let body=''
  const service=createServer(async(req,res)=>{
    for await(const chunk of req)body+=chunk
    res.end(JSON.stringify({choices:[{message:{content:'本地测试回复'}}]}))
  })
  await new Promise(resolve=>service.listen(0,'127.0.0.1',resolve))
  try {
    assert.throws(()=>aiSettings({base:'http://example.org',model:'mock',key:''}))
    const config=aiSettings({base:`http://127.0.0.1:${service.address().port}/v1`,model:'mock',key:'session-only'})
    assert.equal(config.key,undefined)
    assert.equal((await generate({kind:'draft',job:{...position,notes:'aaa_private'},profile:{...resume,original:'bbb_private',intro:`${resume.name} · ${resume.phone}`}})).text,'本地测试回复')
    assert.doesNotMatch(body,/aaa_private|bbb_private|13800000000|测试用户|test@example.org|session-only/)
  }finally{service.close()}
})
test('智能选岗排除过期和已收藏，限制同公司名额并生成两份材料',async()=>{
  const items=[position,{...position,id:'second',title:'销售'},{...position,company:'已过期',id:'third',deadline:'2000-01-01'},{...position,id:'fourth',company:'已收藏'}]
  const report=await shortlist({params:{query:'产品'},resume,limit:5,distinct:true},[items[3]],async()=>({items,plan:{keyword:'产品'},status:[]}))
  assert.equal(report.results.length,1)
  assert.equal(report.results[0].item.id,'example')
  assert.equal(report.skipped,2)
  assert.match(report.results[0].draft,/SQL/)
  assert.match(report.results[0].interview,/反问/)
  assert.equal(report.results[0].flags.length,3)
})
test('并发写冲突拒绝覆盖，保存上一版，重载状态相同',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'applytrail-unit-'))
  process.env.TRAIL_HOME=folder
  const store=await import('../server/store.mjs')
  const first=store.read()
  store.update(first)
  assert.throws(()=>store.update(first),{status:409})
  store.update({data:{...first.data,jobs:[position]},revision:1})
  assert.ok(existsSync(join(folder,'workspace.json.bak')))
  assert.equal(JSON.parse(readFileSync(join(folder,'workspace.json.bak'),'utf8')).revision,1)
  const fresh=await import('../server/store.mjs?reopen')
  assert.deepEqual(fresh.read(),store.read())
})
