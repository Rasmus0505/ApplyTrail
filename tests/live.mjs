import assert from 'node:assert/strict'
import { findJobs,detail } from '../server/jobs.mjs'
import { sources } from '../shared/model.mjs'

const results=await findJobs({sources:Object.keys(sources)})
console.table(results.status)
for(const item of results.items)assert.ok(item.url.startsWith('https://') && item.title && item.company)
for(const source of ['netease','tencent']) {
  const item=results.items.find(row=>row.source===source)
  if(!item)continue
  const full=await detail(item.id)
  assert.equal(full.id,item.id)
  assert.ok(full.description)
  console.log('已读取详情',full.company,full.title)
}
const search=await findJobs({query:'帮我找上海的产品实习，不要游戏'})
console.table(search.status)
assert.ok(search.items.length>0)
assert.ok(search.items.every(item=>item.type==='实习' && item.city.includes('上海') && !item.title.includes('游戏')))
const campus=search.items.find(item=>item.id.startsWith('tencent:campus:'))
if(campus)assert.ok((await detail(campus.id)).description)
console.log(`首屏 ${results.items.length} 条；条件搜索 ${search.items.length} 条。只读访问，未申请。`)
if(results.status.some(row=>row.error) || search.status.some(row=>row.error))process.exitCode=1
