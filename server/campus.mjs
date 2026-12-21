import { existsSync,readFileSync,writeFileSync,renameSync,copyFileSync,statSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { directory } from './store.mjs'
import { companyKey,compile,fold,referenceKey,sectorOf,toJob } from './campus-data.mjs'
import { sync } from './campus-sync.mjs'
import { localDay } from '../shared/model.mjs'
import { intent,tokens } from '../shared/agent.mjs'

const portals=[
  ['国家大学生就业服务平台','https://www.ncss.cn/'],['中国公共招聘网','https://job.mohrss.gov.cn/'],['国聘','https://www.iguopin.com/'],['中国人事考试网','https://www.cpta.com.cn/'],
  ['美团','https://zhaopin.meituan.com/web/position'],['腾讯','https://join.qq.com/post.html'],['网易','https://hr.163.com/job-list.html'],['字节跳动','https://jobs.bytedance.com/campus/position'],
  ['百度','https://talent.baidu.com/'],['京东','https://campus.jd.com/'],['小红书','https://job.xiaohongshu.com/'],['华为','https://career.huawei.com/'],['小米','https://hr.xiaomi.com/'],
  ['快手','https://zhaopin.kuaishou.cn/'],['阿里巴巴','https://talent.alibaba.com/'],['哔哩哔哩','https://jobs.bilibili.com/'],['大疆','https://we.dji.com/'],['米哈游','https://jobs.mihoyo.com/'],
  ['招商银行','https://career.cmbchina.com/'],['中国建设银行','https://job.ccb.com/'],['中国工商银行','https://job.icbc.com.cn/'],['中国农业银行','https://career.abchina.com/'],['国家电网','https://zhaopin.sgcc.com.cn/'],
  ['中国移动','https://job.10086.cn/'],['中国电信','https://job.chinatelecom.com.cn/'],['中国石油','https://zhaopin.cnpc.com.cn/'],['中国石化','https://job.sinopec.com/']
].map(([name,url],index)=>({name,url,kind:index<4?'公共招聘':'招聘官网'}))
const mainFile=join(directory,'campus.json'),extraFile=join(directory,'campus-local.json')
const empty=()=>({notices:[],links:[],refs:[],at:''})
function read(file) {
  if(!existsSync(file))return empty()
  try {return JSON.parse(readFileSync(file,'utf8'))}catch{throw Error('校招索引读取失败，请从 .bak 恢复或重新同步。')}
}
let current,version='',progress=''
function save(file,data) {
  const temp=file+'.'+process.pid+'.tmp'
  writeFileSync(temp,JSON.stringify(data),{mode:0o600,flush:true})
  if(existsSync(file))copyFileSync(file,file+'.bak')
  renameSync(temp,file)
  current=undefined
}
export function install(snapshot) {
  const previous=read(mainFile)
  if(snapshot.notices.length<previous.notices.length*0.7)throw Error('本次公告数量异常减少，保留旧数据。')
  for(const record of snapshot.notices)toJob(record)
  save(mainFile,snapshot)
  return catalog().summary
}
export async function refreshCampus() {
  if(progress)throw Error('正在同步校招库，请稍后再试。')
  progress='准备同步'
  try{return install(await sync(value=>{progress=value}))}finally{progress=''}
}
const dedup=(items,key)=>[...new Map(items.map(item=>[key(item),item])).values()]
const byUpdate=(left,right)=>right.updated.localeCompare(left.updated)
function groupByName(entries) {
  const map=new Map()
  for(const entry of entries) {
    const key=companyKey(entry.company)
    if(!map.has(key))map.set(key,[])
    map.get(key).push(entry)
  }
  return map
}
function catalog() {
  const today=localDay()
  const stamp=[today,...[mainFile,extraFile].map(file=>statSync(file,{throwIfNoEntry:false})?.mtimeMs)].join(':')
  if(current&&stamp===version)return current
  const base=read(mainFile),extra=read(extraFile)
  const refs=dedup([...base.refs,...extra.refs],referenceKey)
  const links=dedup([...portals,...base.links],row=>row.url)
  const codes=groupByName(refs)
  const notices=dedup([...extra.notices,...base.notices].sort((left,right)=>-byUpdate(left,right)),row=>row.id).sort(byUpdate)
  const companies=groupByName(notices)
  const later=new Date(),earlier=new Date()
  later.setDate(later.getDate()+6);earlier.setDate(earlier.getDate()-120)
  const week=localDay(later),cutoff=localDay(earlier)
  const cohorts=new Set(),sectors=new Set()
  let closing=0,recent=0,autumn=0
  for(const item of notices) {
    item.key=companyKey(item.company)
    item.refs=codes.get(item.key)?.length||0
    item.sector=sectorOf(item.campus.industry)
    item.search=fold([item.company,item.roles,item.city,item.degree,item.requirements,item.campus.industry,item.campus.batch,item.campus.ownership,item.campus.cohort].join('|'))
    item.closed=!!item.deadline&&item.deadline<today
    item.recent=item.deadline?!item.closed:item.updated>=cutoff
    item.closing=!!item.deadline&&!item.closed&&item.deadline<=week
    if(item.closing)closing++
    if(item.recent)recent++
    if(item.campus.batch.includes('秋招'))autumn++
    for(const year of item.campus.cohort.split('、').filter(Boolean))cohorts.add(year)
    sectors.add(item.sector)
  }
  const summary={total:notices.length,companies:companies.size,codes:new Set(refs.map(row=>row.code).filter(Boolean)).size,refLinks:refs.filter(row=>row.url).length,
    refCompanies:codes.size,links:links.length,closing,autumn,recent,at:base.at,latest:notices[0]?.updated||'',local:extra.notices.length+extra.refs.length,
    cohorts:[...cohorts].sort().reverse(),sectors:[...sectors].sort(),stats:base.stats,counts:base.counts}
  version=stamp
  current={notices,companies,codes,links,summary}
  return current
}
export const campusStats=()=>({...catalog().summary,progress})
const string=z.string().max(512).default('')
const filters=z.object({tab:z.enum(['notices','companies','refs','links']).default('notices'),query:string,company:string,city:string,batch:string,cohort:string,ownership:string,degree:string,sector:string,exam:string,period:string,kind:string,sort:string,refOnly:z.boolean().default(false),page:z.number().int().min(1).max(100000).default(1)})
const brief=entry=>({company:entry.company,scope:entry.scope,code:entry.code,url:entry.url,date:entry.date})
export function campusInfo(body) {
  const company=companyKey(z.string().max(512).parse(body.company))
  const {codes,companies}=catalog()
  return {refs:(codes.get(company)||[]).map(brief),count:companies.get(company)?.length||0}
}
function matches(row,filter,words,excluded,cities) {
  const meta=row.campus
  return (!filter.company||row.key===companyKey(filter.company)) && (!filter.refOnly||row.refs) &&
    (!filter.period||filter.period==='近期'&&row.recent||filter.period==='7 天内截止'&&row.closing||filter.period==='已截止'&&row.closed||filter.period==='有截止日'&&row.deadline&&!row.closed) &&
    (!cities.length||cities.some(city=>row.city.includes(city))) && (!filter.batch||meta.batch.includes(filter.batch)) && (!filter.cohort||meta.cohort.includes(filter.cohort)) &&
    (!filter.ownership||meta.ownership.includes(filter.ownership)) && (!filter.degree||row.degree.includes(filter.degree)) && (!filter.sector||row.sector===filter.sector) &&
    (!filter.exam||meta.exam===filter.exam) && words.every(word=>row.search.includes(word))&&!excluded.some(word=>row.search.includes(word))
}
export function queryCampus(body) {
  const filter=filters.parse(body)
  const {notices,companies,codes,links,summary}=catalog()
  const words=tokens(filter.query).map(fold)
  const size=18
  function page(rows,render) {
    const pages=Math.max(1,Math.ceil(rows.length/size)),number=Math.min(pages,filter.page)
    return {total:rows.length,page:number,pages,items:rows.slice((number-1)*size,number*size).map(render),summary}
  }
  if(filter.tab==='links')return page(links.filter(row=>(!filter.kind||row.kind===filter.kind)&&words.every(word=>fold(row.name+' '+row.url).includes(word))),({name,url,kind})=>({name,url,kind}))
  if(filter.tab==='refs') {
    const groups=[...codes].filter(([key,items])=>words.every(word=>key.includes(word)||items.some(item=>fold(item.code).includes(word))))
    return page(groups,([key,items])=>({company:items[0].company,refs:items.map(brief),count:companies.get(key)?.length||0}))
  }
  const positive=words.filter(word=>!word.startsWith('-'))
  const excluded=words.filter(word=>word.startsWith('-')&&word.length>1).map(word=>word.slice(1))
  const cities=tokens(filter.city).map(city=>city.replace(/市$/,''))
  const rows=notices.filter(row=>matches(row,filter,positive,excluded,cities))
  if(filter.sort==='截止优先')rows.sort((left,right)=>(left.deadline||'9999').localeCompare(right.deadline||'9999'))
  if(filter.tab==='companies')return page([...groupByName(rows).values()],items=>{
    const row=items[0]
    return {company:row.company,count:items.length,updated:row.updated,industry:row.campus.industry,ownership:row.campus.ownership,refs:row.refs,batches:[...new Set(items.map(item=>item.campus.batch))].slice(0,4)}
  })
  return page(rows,row=>({job:toJob(row),refs:row.refs,closed:row.closed,closing:row.closing,recent:row.recent}))
}
export function campusCandidates(params,stored) {
  const parsed=intent(params.query)
  const type=params.type||parsed.type
  const cities=params.city?tokens(params.city):parsed.locations
  const words=tokens(parsed.keyword).map(fold)
  const excluded=[...parsed.excluded,...tokens(params.exclude)].map(fold)
  const used=new Set(stored.map(item=>item.id))
  const items=[]
  for(const row of catalog().notices) {
    if(!row.recent||used.has(row.id)||type&&row.type!==type||cities.length&&!cities.some(city=>row.city.includes(city.replace(/市$/,''))))continue
    if(!words.every(word=>row.search.includes(word))||excluded.some(word=>row.search.includes(word)))continue
    items.push(toJob(row))
    if(items.length>=120)break
  }
  return {items,plan:parsed,status:[]}
}
const importRequest=z.object({rows:z.array(z.record(z.string().max(120),z.string().max(10000))).min(1).max(30000),commit:z.boolean().default(false)})
export function importCampus(body) {
  const {rows,commit}=importRequest.parse(body)
  const incoming=compile([{name:'local',rows}])
  if(!incoming.notices.length&&!incoming.refs.length)throw Error('未找到带招聘链接的公告或内推码。请检查表头与内容。')
  const before=read(extraFile)
  const notices=dedup([...before.notices,...incoming.notices].sort((left,right)=>-byUpdate(left,right)),row=>row.id)
  const refs=dedup([...before.refs,...incoming.refs],referenceKey)
  const existing=catalog()
  const ids=new Set(existing.notices.map(item=>item.id))
  const keys=new Set([...existing.codes.values()].flat().map(referenceKey))
  const summary={notices:incoming.notices.filter(row=>!ids.has(row.id)).length,refs:incoming.refs.filter(row=>!keys.has(referenceKey(row))).length,ignored:incoming.stats.ignored,examples:[...new Set([...incoming.notices,...incoming.refs].map(row=>row.company))].slice(0,4)}
  if(commit){for(const record of incoming.notices)toJob(record);save(extraFile,{notices,refs,links:[],at:new Date().toISOString()})}
  return summary
}
