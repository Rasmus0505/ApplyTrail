import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { compile,toJob,webUrl,calendarDate } from '../server/campus-data.mjs'
import { directionChoices } from '../shared/agent.mjs'
import { chooseDirection,identity,localDay,initial } from '../shared/model.mjs'
import { shortlist } from '../server/shortlist.mjs'

const home=mkdtempSync(join(tmpdir(),'applytrail-catalog-'))
process.env.TRAIL_HOME=home
const {install,campusStats,campusInfo,importCampus,queryCampus}=await import('../server/campus.mjs')
const source={公司:'示例集团',简历投递链接:'[投递](https://example.org/jobs/Apply?sid=1)',招聘岗位:'数据分析、产品经理（商业、增长）',工作地点:['上海','广州'],更新时间:localDay(),企业类型:['民企'],批次:['秋招'],招聘届次:['2027届','2026'],学历要求:'本科, 硕士',行业类别:['互联网'],是否笔试:['含免笔试']}
const snapshot=compile([{name:'campus',rows:[source,{...source,更新时间:'2025-01-01'},{...source,批次:['春招'],截止时间:'2025-01-01'},
  {...source,公司:'示例集团科技',截止时间:localDay()},{...source,公司:'错列银行',招聘届次:['有笔试'],行业类别:['2027届'],工作地点:['金融业'],招聘岗位:'成都'}]},
  {name:'refs',rows:[{企业名称:'示例集团',内推码:'【内推码】AbcD\nAbcD\n会员可查看\n13800000000'},{企业名称:'示例集团（实习）',内推码:'[内推链接](https://example.org/intern)'},
    {企业名称:'未匹配企业',内推码:'内推码：（工号+姓名）1234 姓名'}]}])

test('链接保留大小写和有效选择器，限制凭据、本机地址与无效日期',()=>{
  assert.equal(webUrl('[申请](https://example.org/Job?filters[0]=ai)'), 'https://example.org/Job?filters[0]=ai')
  assert.equal(webUrl('https://example.org/A?token=q&job=7#/h?refcode=test&post=3'),'https://example.org/A?job=7#/h?post=3')
  for(const link of ['javascript:alert(1)','https://127.0.0.1','https://name@example.org','file:///tmp/test','https://test.local','https://[::1]'])assert.equal(webUrl(link),'')
  assert.equal(calendarDate('2026. 9. 1'),'2026-09-01')
  assert.equal(calendarDate('2026-01-01T00:00:00.000+08:00'),'2026-01-01')
  for(const date of ['11.1','2026/2/29','招满为止'])assert.equal(calendarDate(date),'')
})
test('一条公告可选择多个岗位，共用入口不误合并，也不复制个人草稿',()=>{
  const item=toJob(snapshot.notices[0])
  const choices=directionChoices(item.description.split('\n')[0])
  assert.deepEqual(choices,['数据分析','产品经理（商业、增长）'])
  const first=chooseDirection({...item,notes:'私人',draft:'旧稿'},choices[0])
  assert.equal(first.notes+first.draft,'')
  assert.notEqual(identity(first),identity(chooseDirection(item,choices[1])))
  assert.equal(identity(first),identity(chooseDirection(item,' 数据分析 ')))
  assert.doesNotMatch(first.description,/产品经理/)
  assert.throws(()=>chooseDirection(first,'数据分析'))
})
test('同名归组、批次、错列修正、模糊截止与严格内推关联',()=>{
  const stats=install(snapshot)
  assert.deepEqual([stats.total,stats.companies,stats.stats.duplicate,stats.stats.repaired,stats.codes,stats.refLinks],[4,3,1,1,1,1])
  assert.equal(queryCampus({period:'近期'}).total,3)
  assert.equal(queryCampus({period:'已截止'}).total,1)
  assert.equal(queryCampus({period:'7 天内截止'}).total,1)
  const match=queryCampus({batch:'秋招',cohort:'2026届',sector:'互联网与软件',refOnly:true,exam:'含免笔试',city:'北京、上海',query:'产品 -销售'})
  assert.equal(match.total,1)
  assert.equal(match.items[0].job.updated,localDay())
  assert.equal(queryCampus({tab:'companies',company:'错列银行',city:'成都',cohort:'2027届',sector:'金融与投资',exam:'有笔试'}).total,1)
  assert.equal(campusInfo({company:'示例集团科技'}).refs.length,0)
  assert.equal(campusInfo({company:'示例集团'}).refs.length,2)
  assert.doesNotMatch(JSON.stringify(match),/AbcD|13800000000/)
  assert.throws(()=>install({...snapshot,notices:[]}))
  assert.equal(campusStats().total,4)
})
test('腾讯表头预览不写盘，跨快照合并幂等，重载不动看板',async()=>{
  install(snapshot)
  const rows=[{公司名称:'下一站',招聘岗位:'数据分析师',行业大类:'金融',招聘对象:'2027届 本科及以上',批次:'秋招',企业性质:'民营企业',网申状态:'[申请](https://example.org/b)',官方公告:'https://example.org/notice',更新时间:localDay(),内推码:'内推码【TS123】'}]
  assert.equal(importCampus({rows}).notices,1)
  assert.equal(existsSync(join(home,'campus-local.json')),false)
  assert.throws(()=>importCampus({commit:true,rows:[{公司:'无效',内推码:'会员可查看'}]}))
  importCampus({rows,commit:true})
  assert.equal(importCampus({rows,commit:true}).refs,0)
  install(snapshot)
  const loaded=await import('../server/campus.mjs?reload')
  const feed=loaded.queryCampus({city:'',query:'下一站',cohort:'2027届',degree:'本科',ownership:'民企'})
  assert.equal(feed.items[0].job.campus.announcement,'https://example.org/notice')
  assert.equal(feed.items[0].job.url,'https://example.org/b')
  assert.equal(loaded.campusStats().total,5)
  const report=await shortlist({campus:true,params:{query:'数据分析'},resume:initial().profiles[0],limit:5,distinct:true},[feed.items[0].job],()=>assert.fail('不应访问招聘官网'))
  assert.equal(report.results.length,2)
  assert.ok(report.results.every(row=>row.flags.length&&row.item.campus&&row.item.company!=='下一站'))
  assert.equal(existsSync(join(home,'workspace.json')),false)
})
