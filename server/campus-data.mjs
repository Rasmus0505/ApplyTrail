import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { job } from '../shared/model.mjs'

const text=value=>String(Array.isArray(value)?value.join('、'):value??'').trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b\ufeff]/g,'').replace(/^(?:[—\-/]+|暂无|无|null|未明确|会员可查看)$/,'')
const plain=value=>text(value).replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\s+/g,' ').trim()
const unique=values=>[...new Set(values.filter(Boolean))]
const digest=parts=>createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0,28)
export const fold=value=>text(value).normalize('NFKC').toLowerCase().replace(/\s+/g,'')
export const companyKey=name=>fold(name).replace(/\(实习\)$/,'')
const privateParam=/^(utm_|.*token(?:from)?$|session(id)?$|auth$|password$|xsec_source$|openid$|wxwork_userid$|access_code$|referraluser|share_from_user|author_share$|user_id$|phone$|mobile$|email$)/i
function cleanParams(params,referral) {
  for(const name of [...params.keys()]) {
    if(privateParam.test(name)||(!referral&&/^(refcode|invitecode|recommendcode|recommendid|referralcode|campussharecode|recom)$/i.test(name)))params.delete(name)
  }
}

export function webUrl(value,referral=false) {
  const raw=text(value).replaceAll('&amp;','&')
  const target=raw.match(/\]\(\s*(https?:\/\/[^\s)]+)\)/i)?.[1] || raw.match(/^https?:\/\/[^\s]+/i)?.[0]
  if(!target || target.length>4096)return ''
  try {
    const url=new URL(target)
    const host=url.hostname.replace(/\.$/,'')
    if(url.username||url.password||!host.includes('.')||isIP(host)||host.startsWith('[')||/\.(local|localhost|internal|ccl|mol)$/i.test(host))return ''
    if(url.pathname.endsWith('.'))url.pathname=url.pathname.slice(0,-1)
    if(url.search.endsWith('[{')||url.search.endsWith('['))url.search=''
    cleanParams(url.searchParams,referral)
    const split=url.hash.indexOf('?')
    if(split!==-1) {
      const params=new URLSearchParams(url.hash.slice(split+1))
      const size=params.size
      cleanParams(params,referral)
      if(params.size!==size)url.hash=url.hash.slice(0,split)+(params.size?'?'+params:'')
    }
    return url.href.length<=4096?url.href:''
  }catch{return ''}
}
export function calendarDate(value) {
  const match=text(value).replace(/\s/g,'').match(/^(20\d{2}|2\d)[./年-](\d{1,2})[./月-](\d{1,2})日?(?:T.*)?$/)
  if(!match)return ''
  const result=[match[1].length===2?'20'+match[1]:match[1],match[2].padStart(2,'0'),match[3].padStart(2,'0')].join('-')
  const parsed=new Date(result+'T00:00:00Z')
  return Number.isFinite(+parsed)&&parsed.toISOString().startsWith(result)?result:''
}
const sectors=[
  ['金融与投资',/金融|证券|银行|投资|基金|保险|信托/],['互联网与软件',/互联网|游戏|人工智能|IT|软件|计算机|信息技术|数字/],
  ['电子与通信',/芯片|通信|电子|半导体|硬件|光电/],['能源与化工',/能源|化工|电力|环保|矿业|石油|材料/],
  ['制造与汽车',/汽车|制造|机械|工业|航天|航空|设备|机器人/],['消费与零售',/消费|零售|食品|快消|餐饮|服装|贸易/],
  ['医疗与生物',/医疗|生物|医药|健康|制药/],['教育与科研',/教育|科研|学校|研究/],['建筑与地产',/工程|地产|建筑|房产/],
  ['物流与交通',/交通|物流|运输|仓储/],['文娱与传媒',/媒体|传媒|文化|娱乐|影视|广告|出版/],['专业服务',/咨询|服务|审计|律所/]
]
export const sectorOf=value=>sectors.find(([,pattern])=>pattern.test(value))?.[0] || '其他行业'
function years(value) {
  return unique([...value.matchAll(/(?<!\d)(?:20)?(2\d|3\d)(?:届|(?!\d))/g)].map(match=>'20'+match[1]+'届')).sort().join('、') || (value.includes('不限届')?'不限届':'')
}
function cleanNote(value) {
  const note=plain(value)
  return /必看文档|看教程|会员可|内推码|推荐码|微信号|\b1[3-9]\d{9}\b|@|https?:/i.test(note)?'':note.slice(0,2500)
}
function normalize(row,company,origin,stats) {
  const shifted=/笔试/.test(text(row.招聘届次)) && /20\d\d/.test(text(row.行业类别))
  if(shifted)stats.repaired++
  const available=text(row.批次||row.招聘类型||row.招聘批次||row.类型)
  const cohort=years(shifted?text(row.行业类别):text(row.招聘届次||row.届次||row.毕业年份||row.面向届别||row.招聘对象)||available)
  const batch=available.replace(/(?:20)?\d{2}届/g,'').slice(0,80) || '校招'
  const roles=shifted?'':cleanNote(row.招聘岗位||row.岗位||row.岗位名称||row.职位名称||row.职位||row.job_title||row.title)
  const city=plain(shifted?row.招聘岗位:row.工作地点||row.城市||row.地点||row.location).replace(/[，,;；]+\s*/g,'、').slice(0,512)
  const ownership=plain(row.企业类型||row.企业性质||row.公司性质).replace(/国央企|央国企|国有企业/,'央国企').replace(/私企|民营企业/,'民企').slice(0,80)
  const industry=plain(shifted?row.工作地点:row.行业类别||row.公司行业||row.行业||row.所属行业||row.行业大类).split('、').filter(name=>name!==ownership&&!(ownership==='央国企'&&/^(国企|央企|其他)$/.test(name))).join('、').slice(0,120)
  const examText=plain(shifted?row.招聘届次:row.是否笔试||row.是否免笔试||row.笔试)
  const exam=/无笔试|没有笔试|免笔试|部分岗位有笔试部分没有/.test(examText)?'含免笔试':/不清楚|未明确|未知/.test(examText)?'':/有笔试|需笔试/.test(examText)?'有笔试':''
  const updated=calendarDate(row.更新时间||row.更新日期||row.发布日期||row.开始时间)
  const end=plain(row.截止时间||row.截止日期||row.投递截止时间||row.deadline)
  const deadline=calendarDate(end)
  const until=deadline || (/招满|尽快|长期/.test(end)?end.slice(0,24):'待核实')
  const announcement=webUrl(row.公告链接||row.招聘公告||row.原文链接||row.官方公告)
  const apply=webUrl(row.简历投递链接||row.投递链接||row.网申链接||row.申请链接||row.网申地址||row.岗位链接||row.url||row.job_url||row.网申状态)
  const url=apply||announcement
  if(!url)return null
  const channel=!apply||/^https?:\/\/(?:mp\.weixin\.qq\.com|www\.xiaohongshu\.com)\//.test(apply)?'公告入口':'投递入口'
  const degree=plain(row.学历要求||row.学历||text(row.招聘对象).match(/(?:大专|本科|硕士|博士|专科|研究生).*/)?.[0]).replace(/[,，]\s*/g,'、').slice(0,150)
  const details=cleanNote(row.备注||row.招聘说明)
  const requirements=cleanNote(row.专业要求||row.岗位要求||row.requirements)
  const summary=roles.replace(/^(?:招聘岗位|岗位类别)[：:]/,'').replace(/[,，;；]+\s*/g,'、')
  const title=!summary||/^(企业公告内查看|详见公告|详情见官网|全国多地)$/.test(summary)?`${cohort} ${batch}招聘公告`.trim():summary.length>46?summary.slice(0,45)+'…':summary
  const type=batch.includes('实习')?'实习':batch.includes('社招')?'社招':'校招'
  const businessKey=[companyKey(company),announcement||apply,fold(roles).replace(/[,、;]+/g,'、'),cohort,batch,city]
  const id='campus:'+digest(businessKey)
  return {id,company,title,type,city,degree,url,deadline,updated,roles,details,requirements,
    campus:{announcement,batch,cohort,industry,ownership,exam,until,channel},origin}
}
export function toJob(record) {
  const {roles,details,campus}=record
  const {batch,cohort,ownership,industry,exam,until,channel}=campus
  const description=[roles||'具体岗位请在公告中查看。',[batch,cohort,ownership,industry].filter(Boolean).join(' · '),
    [exam,until,channel].filter(Boolean).join(' · '),details].filter(Boolean).join('\n')
  return job.parse({...record,team:[cohort,batch].filter(Boolean).join(' · '),source:'campus',description})
}
function referrals(row,company,origin) {
  const input=text(row.内推码||row.推荐码||row.邀请码)
  const scope=/实习/.test(company+text(row.招聘类型||row.批次)+input)?'实习':/社招/.test(input)?'社招':''
  const date=calendarDate(row.日期||row.更新日期||row.更新时间)
  const entries=[]
  const add=(code,url)=>entries.push({company:company.replace(/(?:（实习）|实习内推)$/,''),scope,code,url,date,origin})
  for(const line of input.split(/[\r\n，,、；;]+/)) {
    const target=webUrl(line,true)
    if(target){add('',target);continue}
    const code=line.trim().replace(/^.{0,25}?(?:内推码|推荐码|邀请码|实习内推)[\s【】「」:：]*/,'').replace(/[】」]$/,'').match(/^([a-zA-Z0-9_-]{4,32})(?:\s*[（(【].*)?$/)?.[1]
    if(code&&!/^(?:none|null|未提供|https?|undefined|[-_]+|1[3-9]\d{9})$/i.test(code))add(code,'')
  }
  const link=webUrl(row.内推链接||row.推荐链接,true)
  if(link)add('',link)
  return entries
}
function links(row,origin) {
  const items=[]
  for(const suffix of ['','2']) {
    const name=plain(row['公司'+suffix])
    const url=webUrl(row['链接'+suffix])
    if(url.includes('%20'))continue
    if(name&&url)items.push({name,url,kind:/政府|人力资源|委员会|教育部/.test(name)?'公共招聘':'企业官网',origin})
  }
  for(const [field,value] of Object.entries(row))if(/^(公司2?|字段 \d+)$/.test(field)) {
    for(const match of text(value).matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
      const url=webUrl(match[2])
      if(url)items.push({name:match[1],url,kind:match[1].length<=5?'地方招考':'公共招聘',origin})
    }
  }
  return items
}
export const referenceKey=entry=>[companyKey(entry.company),entry.code||entry.url,entry.scope].join('|')
export function compile(groups) {
  const notices=new Map(),refs=new Map(),directory=new Map()
  const stats={read:0,repaired:0,ignored:0,duplicate:0}
  for(const {name,rows} of groups)for(const [index,row] of rows.entries()) {
    stats.read++
    const origin=`${name}:${row.record_id||index+1}`
    if(name==='links') {
      for(const item of links(row,origin))directory.set(item.url,item)
      continue
    }
    const company=plain(row.公司||row.企业名称||row.公司名称||row.单位名称||row.企业||row.company)
    if(!company||company.length>160||/表格使用说明|获取校招最新动态|教程|^公司名称$|^企业名称$|https?:\/\//.test(company)){stats.ignored++;continue}
    const entries=referrals(row,company,origin)
    for(const entry of entries)refs.set(referenceKey(entry),entry)
    const record=normalize(row,company,origin,stats)
    if(!record){if(!entries.length)stats.ignored++;continue}
    const prior=notices.get(record.id)
    if(prior)stats.duplicate++
    if(!prior||prior.updated<record.updated)notices.set(record.id,record)
  }
  return {notices:[...notices.values()],refs:[...refs.values()],links:[...directory.values()],stats,at:new Date().toISOString()}
}
