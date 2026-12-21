import { z } from 'zod'
import { findJobs,detail } from './jobs.mjs'
import { identity,profile,search,localDay } from '../shared/model.mjs'
import { rankCandidates,draftFor } from '../shared/agent.mjs'

const request=z.object({params:search,resume:profile,limit:z.number().int().min(1).max(12),distinct:z.boolean(),campus:z.boolean().default(false)})
export async function shortlist(body,stored,lookup=findJobs,load=detail) {
  const {params,resume,limit,distinct,campus}=request.parse(body)
  const feed=campus?(await import('./campus.mjs')).campusCandidates(params,stored):await lookup({...params,page:1})
  const seen=new Set(stored.map(identity))
  const pool=feed.items.filter(item=>!seen.has(identity(item)) && (!item.deadline || item.deadline>=localDay()))
  const ranked=rankCandidates(pool,resume,stored,feed.plan.keyword)
  const missing=ranked.filter(row=>row.item.source==='tencent' && !row.item.requirements).slice(0,4)
  let enriched=0
  for(const {item} of missing) {
    try {
      const details=await load(item.id)
      Object.assign(item,{description:details.description,requirements:details.requirements})
      enriched++
    }catch{}
  }
  const sorted=rankCandidates(pool,resume,stored,feed.plan.keyword)
  const used=new Set(),results=[]
  for(const row of sorted) {
    if(distinct && used.has(row.item.company))continue
    used.add(row.item.company)
    if(row.item.campus)row.flags.push('招聘公告可能含多个岗位，申请前请核对岗位名称、资格和开放状态')
    results.push({...row,draft:draftFor(row.item,resume,'draft'),interview:draftFor(row.item,resume,'interview')})
    if(results.length>=limit)break
  }
  return {results,sourceStatus:feed.status,found:feed.items.length,skipped:feed.items.length-pool.length,enriched,attempted:missing.length}
}
