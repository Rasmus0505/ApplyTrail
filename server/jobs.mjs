import { job, sources, search, identity,domestic } from '../shared/model.mjs'
import { intent, tokens } from '../shared/agent.mjs'

const cache = new Map()
export async function readJSON(url, payload, timeout = 14000) {
  const response = await fetch(url, {
    method:payload ? 'POST':'GET', headers:payload ? {'Content-Type':'application/json'} : {},
    body:payload ? JSON.stringify(payload) : undefined, signal:AbortSignal.timeout(timeout)
  })
  if (!response.ok) throw Error(`HTTP ${response.status}`)
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > 32 * 1024 * 1024) throw Error('响应超过上限')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

const day = value => value && !isNaN(+new Date(value)) ? new Date(value).toISOString().slice(0,10) : ''
const cityList = list => (list || []).map(city=>city.replace(/市$/,'')).join('、')
const clean = content => (content || '').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
  .replace(/<\/?(?:p|div|li|br|h[1-6])\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\n\s*\n/g,'\n').trim()
const role = value => /intern\b|internship|实习/i.test(value) ? '实习' : /graduate|校招|应届/i.test(value) ? '校招' : '社招'

function tencent(post) {
  return { id:post.PostId, title:post.RecruitPostName, city:post.LocationName, team:[post.BGName,post.CategoryName].filter(Boolean).join(' · '),
    description:post.Responsibility, requirements:post.Requirement, years:post.RequireWorkYearsName,
    updated:post.LastUpdateTime?.replace(/年|月/g,'-').replace('日',''), url:`https://careers.tencent.com/jobdesc.html?postId=${post.PostId}` }
}
function netease(post) {
  return { id:post.id,title:post.name,city:cityList(post.workPlaceNameList),team:post.productName || post.firstDepName,
    type:post.workType==='1'?'实习':role(post.name),description:post.description,requirements:post.requirement,
    years:post.reqWorkYearsName,degree:post.reqEducationName,updated:day(post.updateTime),url:`https://hr.163.com/job-detail.html?id=${post.id}` }
}
const code = {'1':'校招','2':'实习','3':'社招'}
const normalize = (source,raw) => job.parse(Object.fromEntries(Object.entries({ ...raw, description:raw.description?.slice(0,30000),
  requirements:raw.requirements?.slice(0,20000), type:raw.type || role(raw.title),company:sources[source],source,id:`${source}:${raw.id}`
}).filter(([,value])=>value!=null)))

const size = 40
async function campus(query,page,type) {
  const projects=await cached('tencent:campus:projects',()=>readJSON('https://join.qq.com/api/v1/position/getProjectMapping'),false)
  const projectMappingIdList=projects.data.flatMap(project=>project.subProjectList || [])
    .filter(project=>project.status===1 && (type==='实习'?/实习/.test(project.projectName):!(/实习/.test(project.projectName))))
    .map(project=>project.mappingId)
  if(!projectMappingIdList.length) return {list:[],more:false}
  const result=await readJSON('https://join.qq.com/api/v1/position/searchPosition',{
    projectIdList:[],projectMappingIdList,keyword:query,bgList:[],workCountryType:0,workCityList:[],recruitCityList:[],positionFidList:[],pageIndex:page,pageSize:size
  })
  const list=result.data.positionList.filter(post=>post.postId).map(post=>normalize('tencent',{
    id:`campus:${post.postId}`, title:post.positionTitle, city:post.workCities?.trim().replace(/\s+/g,'、'), team:post.projectName,
    url:`https://join.qq.com/post_detail.html?postid=${post.postId}`, type:/实习/.test(post.projectName)?'实习':'校招'
  }))
  return {list,more:result.data.count>page*size}
}
async function domesticFeed(source,query,page,type) {
  let list,total
  if (source==='meituan') {
    const typeCode=type==='实习'?['6','2']:type==='校招'?['1']:[]
    const result = await readJSON('https://zhaopin.meituan.com/api/official/job/getJobList', {page:{pageNo:page,pageSize:size},jobShareType:'1',keywords:query,
      ...(typeCode.length?{typeCode,jobType:[{code:'4',subCode:typeCode}]}:{})})
    list = result.data.list.map(post=>({ id:post.jobUnionId,title:post.name,city:cityList(post.cityList.map(city=>city.name)),team:post.jobFamily,
      type:code[post.jobType],description:post.jobDuty,requirements:post.jobRequirement,updated:day(post.refreshTime),
      url:`https://zhaopin.meituan.com/web/position/detail?jobUnionId=${post.jobUnionId}` }))
    total = result.data.page?.totalCount
  } else if (source==='netease') {
    const result = await readJSON('https://hr.163.com/api/hr163/position/queryPage',{currentPage:page,pageSize:size,keyword:query,...(type==='实习'?{workType:'1'}:{})})
    list = result.data.list.map(netease)
    total = result.data.total
  } else {
    if(type==='校招'||type==='实习')return campus(query,page,type)
    const result = await readJSON(`https://careers.tencent.com/tencentcareer/api/post/Query?pageIndex=${page}&pageSize=${size}&language=zh-cn&keyword=${encodeURIComponent(query)}`)
    if (result.Code !== 200) throw Error('接口未返回岗位')
    list = (result.Data.Posts || []).filter(post=>post.IsValid!==false).map(tencent)
    total = result.Data.Count
  }
  return { list:list.map(raw=>normalize(source,raw)),more:total==null?list.length===size:total>page*size }
}

async function globalFeed(source) {
  if (['figma','stripe'].includes(source)) {
    const result = await readJSON(`https://boards-api.greenhouse.io/v1/boards/${source}/jobs?content=true`)
    return result.jobs.map(post=>({ id:post.id,title:post.title,city:post.location?.name,team:post.departments?.[0]?.name,
      description:clean(post.content),updated:day(post.updated_at),url:post.absolute_url,deadline:day(post.application_deadline) }))
  }
  if (source==='binance') {
    const result = await readJSON('https://api.lever.co/v0/postings/binance?mode=json')
    return result.map(post=>({ id:post.id,title:post.text,city:post.categories?.location,team:post.categories?.team,
      description:[post.descriptionPlain,...(post.lists || []).map(line=>`${line.text}\n${clean(line.content)}`)].join('\n'),
      updated:day(post.createdAt),url:post.hostedUrl }))
  }
  const result = await readJSON(`https://api.ashbyhq.com/posting-api/job-board/${source}`)
  return result.jobs.filter(post=>post.isListed!==false).map(post=>({ id:post.id,title:post.title,city:[post.location,post.isRemote?'远程':''].filter(Boolean).join(' · '),
    team:post.team,description:post.descriptionPlain,updated:day(post.publishedAt),url:post.jobUrl,type:role(post.employmentType+' '+post.title) }))
}

async function cached(key,request,refresh) {
  const found=cache.get(key)
  if (found && (!found.ready || !refresh && found.until>Date.now())) return found.promise
  if (cache.size>=36) cache.delete(cache.keys().next().value)
  const record={until:Date.now()+300000,ready:false}
  record.promise=request().then(result=>{record.ready=true;return result}).catch(error=>{cache.delete(key);throw error})
  cache.set(key,record)
  return record.promise
}
export function searchPlan(input) {
  const config=search.parse(input)
  const plan=intent(config.query)
  const requested=Object.entries(sources).filter(([,name])=>plan.keyword.toLowerCase().startsWith(name.toLowerCase()))
  for(const [,name] of requested)plan.keyword=plan.keyword.replace(new RegExp(name,'ig'),' ').trim()
  const selected=requested.length?requested.map(([key])=>key):plan.locations.includes('海外') && config.sources.every(source=>domestic.includes(source))?Object.keys(sources).filter(source=>!domestic.includes(source)):config.sources
  return { ...config,sources:selected,keyword:plan.keyword,locations:config.city?tokens(config.city):plan.locations,
    type:config.type || plan.type,excluded:[...plan.excluded,...tokens(config.exclude)] }
}
export async function findJobs(input,refresh=false) {
  const plan=searchPlan(input)
  const { page,keyword,locations,type,excluded }=plan
  const records=await Promise.all([...new Set(plan.sources)].map(async source=>{
    try {
      let result
      if (['meituan','netease','tencent'].includes(source)) {
        result=await cached([source,keyword,page,type].join(':'),()=>domesticFeed(source,keyword,page,type),refresh)
      } else {
        const all=await cached(source,()=>globalFeed(source),refresh)
        const filtered=all.filter(raw=>tokens(keyword).every(word=>(raw.title+' '+raw.team+' '+raw.description).toLowerCase().includes(word.toLowerCase())))
        result={list:filtered.slice((page-1)*size,page*size).map(raw=>normalize(source,raw)),more:filtered.length>page*size}
      }
      const items=result.list.filter(item=>(!type || item.type===type) && (!locations.length || locations.some(city=>city==='海外'?!domestic.includes(item.source):item.city.toLowerCase().includes(city.toLowerCase().replace(/市$/,'')))) &&
        !excluded.some(word=>[item.title,item.team,item.company,item.city].join(' ').toLowerCase().includes(word.toLowerCase())))
      return {source,items,count:items.length,scanned:result.list.length,more:result.more && page<20}
    } catch(error) {
      return {source,items:[],count:0,scanned:0,more:false,error:error.name==='TimeoutError'?'访问超时':error.message.startsWith('HTTP')?error.message:'官网未响应或数据格式变更'}
    }
  }))
  const jobs=new Map()
  for(let index=0;index<size;index++) for(const record of records) {
    const item=record.items[index]
    if (item) jobs.set(identity(item),item)
  }
  return {items:[...jobs.values()],status:records.map(({items,...info})=>info),plan,at:new Date().toISOString()}
}
export async function detail(id) {
  if(/^tencent:campus:\d{1,24}$/.test(id)) {
    const key=id.split(':')[2]
    const result=await readJSON(`https://join.qq.com/api/v1/jobDetails/getJobDetailsByPostId?postId=${key}`)
    if(!result.data?.postId)throw Error('岗位可能已下架')
    const post=result.data
    return normalize('tencent',{id:`campus:${key}`,title:post.title,city:[post.workCityList].flat().filter(Boolean).join('、'),team:post.projectName,
      type:/实习/.test(post.projectName)?'实习':'校招',url:`https://join.qq.com/post_detail.html?postid=${key}`,
      description:post.desc || post.topicDetail,requirements:post.request || post.topicRequirement})
  }
  const [source,number]=id.split(':')
  if (!/^\d{1,24}$/.test(number)) throw Error('无效的岗位编号')
  if (source==='tencent') {
    const result=await readJSON(`https://careers.tencent.com/tencentcareer/api/post/ByPostId?postId=${number}&language=zh-cn`)
    if(!result.Data?.PostId || result.Data.IsValid===false) throw Error('岗位可能已下架')
    return normalize(source,tencent(result.Data))
  }
  if (source==='netease') {
    const result=await readJSON(`https://hr.163.com/api/hr163/position/query?id=${number}`)
    if(!result.data?.id) throw Error('岗位可能已下架')
    return normalize(source,netease(result.data))
  }
  throw Error('请在招聘官网查看最新详情')
}
