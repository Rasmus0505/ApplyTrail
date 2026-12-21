import { z } from 'zod'

z.config({ jitless:true })

const short = z.string().max(512).default('')
const text = z.string().max(40000).default('')
const key = z.string().min(1).max(256)
const link = z.string().max(4096).refine(value => {
  if (!value) return true
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
  } catch { return false }
}).default('')
export const stages = ['已收藏', '准备中', '已投递', '笔试', '面试', 'Offer', '已结束']
export const sources = {
  meituan: '美团', netease: '网易', tencent: '腾讯', figma: 'Figma',
  linear: 'Linear', stripe: 'Stripe', openai: 'OpenAI', binance: 'Binance'
}
export const domestic = ['meituan', 'netease', 'tencent']
export const entry = z.object({
  org: short, role: short, degree: short, from: short, to: short, detail: text
})
export const profile = z.object({
  id: key, label: z.string().trim().min(1).max(100), name: short, email: short, phone: short,
  city: short, target: short, cities: short, website: short, github: short, linkedin: short,
  firstName: short, lastName: short, languages: short, years: short, skills: text, intro: text,
  education: z.array(entry).max(30).default([]), work: z.array(entry).max(80).default([]),
  projects: z.array(entry).max(80).default([]), answers: z.array(z.object({ question: short, answer: text })).max(150).default([]),
  original: z.string().max(100000).default('')
})
export const job = z.object({
  id: key, company: z.string().trim().min(1).max(512), title: z.string().trim().min(1).max(512),
  city: short, team: short, type: short, salary: short, degree: short, years: short, source: short,
  url: link, updated: short, description: text, requirements: text,
  campus: z.object({announcement:link,batch:short,cohort:short,industry:short,ownership:short,exam:short,until:short,channel:short}).optional(),
  stage: z.enum(stages).default('已收藏'), notes: text, draft: text, interview: text, resume: short,
  deadline: short, saved: short, history: z.array(z.object({ at: short, action: short })).max(250).default([])
})
export const event = z.object({ id: key, jobId: short, title: z.string().trim().min(1).max(512),
  time: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/), notes: text, done: z.boolean().default(false) })
export const search = z.object({
  query: z.string().max(180).default(''), sources: z.array(z.enum(Object.keys(sources))).min(1).max(8).default(domestic),
  city: short, type: short, exclude: short, page: z.number().int().min(1).max(20).default(1)
})
export const subscription = search.extend({ id: key, seen: z.array(key).max(3000), checked: short })
export const workspace = z.object({
  schema: z.literal('applytrail-1'), profiles: z.array(profile).min(1).max(25), active: key,
  jobs: z.array(job).max(8000), events: z.array(event).max(8000), watches: z.array(subscription).max(60)
}).refine(state => state.profiles.some(item => item.id === state.active) &&
  [state.jobs, state.events, state.profiles, state.watches].every(items => new Set(items.map(item => item.id)).size === items.length),
  '数据包含重复编号或无效的默认简历')

export function initial() {
  return workspace.parse({schema:'applytrail-1', profiles:[{ id:'base',label:'默认简历' }], active:'base',jobs:[],events:[],watches:[]})
}

export function localDay(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0,10)
}

export function identity(item) {
  if (item.source==='campus') return item.id
  if (!item.url) return `${item.company}|${item.title}|${item.city}`.toLowerCase().replace(/\s/g,'')
  try {
    const url = new URL(item.url)
    for (const name of [...url.searchParams.keys()]) if (/^(utm_|source$|from$|gh_src$|ref$)/i.test(name)) url.searchParams.delete(name)
    url.searchParams.sort()
    return url.href.replace(/^https?:\/\//, '').replace(/\/$/, '')
  } catch { return item.id }
}

export function chooseDirection(item,name) {
  const title=z.string().trim().min(2).max(80).parse(name)
  if(!item.campus||item.id.includes(':role:'))throw Error('请选择原始校招公告')
  const key=title.normalize('NFKC').toLowerCase().replace(/\s+/g,'')
  const {company,city,team,type,degree,url,updated,deadline,requirements,campus}=item
  const description=[`目标岗位：${title}`,...item.description.split('\n').slice(1)].join('\n')
  return job.parse({id:`${item.id}:role:${key}`,source:'campus',company,title,city,team,type,degree,url,updated,deadline,requirements,campus,description})
}
