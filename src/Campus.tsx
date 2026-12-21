import { useEffect,useRef,useState } from 'react'
import { ArrowRight,ArrowUpRight,BookOpen,Building2,Check,ChevronLeft,ChevronRight,Clock3,Database,ExternalLink,FileSpreadsheet,GraduationCap,MapPin,RefreshCw,Search,SlidersHorizontal,Ticket,Upload,X } from 'lucide-react'
import { cities,intent,tokens } from '../shared/agent.mjs'
import { api,message,stamp,useApp,type Job } from './data'
import { Button,CompareBar,CopyButton,Empty,Modal,SaveButton,Select,Tool } from './ui'
import { campusFile,type SheetRow } from './campusImport'

const tabs=[{key:'notices',name:'招聘公告',metric:'total'},{key:'companies',name:'企业名录',metric:'companies'},{key:'refs',name:'内推码',metric:'codes'},{key:'links',name:'招聘导航',metric:'links'}] as const
type Tab=typeof tabs[number]['key']
type Summary={total:number,companies:number,codes:number,refLinks:number,refCompanies:number,links:number,closing:number,autumn:number,recent:number,at:string,latest:string,local:number,cohorts:string[],sectors:string[],progress?:string,stats?:{read:number,repaired:number,duplicate:number},counts?:{campus:number,supplement:number,refs:number,links:number}}
type RefItem={code:string,url:string,scope:string,date:string}
type RefGroup={company:string,count:number,refs:RefItem[]}
type Notice={job:Job,refs:number,closed:boolean,closing:boolean,recent:boolean}
type Employer={company:string,industry:string,ownership:string,count:number,refs:number,batches:string[],updated:string}
type Portal={name:string,url:string,kind:string}
type Results={summary:Summary,page:number,pages:number,total:number,items:(Notice|Employer|RefGroup|Portal)[]}
type Preview={notices:number,refs:number,ignored:number,examples:string[]}
const format=(value:number)=>value.toLocaleString('zh-CN')
const source='https://gcn14f8b1xu1.feishu.cn/base/WNcRbTcsSaUi2usaKu8csm1qnU2?table=tbl9Z9a9ynA7Pagk&view=vewFArTk4K'
const book='https://docs.qq.com/sheet/DS0JPSmtaZk5SUHdw?tab=yomj79'
const jobsBook='https://docs.qq.com/sheet/DS0JPSmtaZk5SUHdw?tab=0vnh5f'
const initial=(tab:Tab='notices')=>({tab,period:tab==='notices'?'近期':'',page:1,company:'',query:'',city:'',batch:'',cohort:'',ownership:'',degree:'',sector:'',exam:'',kind:'',refOnly:false,sort:'最新更新'})
type Filter=ReturnType<typeof initial>
let last=initial()

export function CampusEntry({query}:{query:string}) {
  const {go,params}=useApp()
  const [stats,setStats]=useState<Summary>()
  useEffect(()=>{api<Summary>('campus-summary').then(setStats).catch(()=>{})},[])
  function visit() {
    const plan=intent(query)
    const city=params.city||plan.locations.join('、')
    const exclude=[...plan.excluded,...tokens(params.exclude)].map(word=>'-'+word).join(' ')
    last={...initial(),query:[plan.keyword,exclude].filter(Boolean).join(' '),city,batch:(params.type||plan.type)==='实习'?'实习':''}
    go('campus')
  }
  return <button className="campus-entry" onClick={visit}><GraduationCap size={19}/><b>投迹校招库</b>
    <span>{stats?.total?`${format(stats.companies)} 家企业 · ${format(stats.total)} 条公告 · ${stats.codes} 个内推码`:'秋招、春招、实习与内推码'}</span><strong>{query?'带关键词去查':'进入校招库'} <ArrowRight size={15}/></strong></button>
}

function Badge({name}:{name:string}) {
  const tone=[...name].reduce((sum,char)=>sum+char.charCodeAt(0),0)%6
  const short=name.replace(/^(?:中国|北京|上海|广州|深圳|浙江|江苏|山东|杭州|广东)市?/,'').replace(/^[（(]/,'')
  return <span className="campus-badge" data-tone={tone} aria-hidden>{(short||name).slice(0,2)}</span>
}
function Codes({items}:{items:RefItem[]}) {
  return <div className="ref-codes">{items.map((entry,index)=><div key={index} className="line mini">
    {entry.scope&&<small>{entry.scope}</small>}{entry.code?<><code>{entry.code}</code><CopyButton value={entry.code}/></>:<a href={entry.url} target="_blank" rel="noreferrer" title={new URL(entry.url).host}>内推链接 <ArrowUpRight size={15}/></a>}
    {entry.date&&<small>{entry.date}</small>}
  </div>)}</div>
}
export function Referral({job}:{job:Job}) {
  const [group,setGroup]=useState<RefGroup>()
  useEffect(()=>{
    let valid=true
    setGroup(undefined)
    api<RefGroup>('campus-info',{company:job.company}).then(result=>{if(valid)setGroup(result)}).catch(()=>{})
    return ()=>{valid=false}
  },[job.company])
  if(!group?.refs.length)return null
  return <section className="ref-box"><div className="line"><Ticket size={16}/><b>同名企业内推</b><small>请核对届别和有效期，不会自动填写</small></div><Codes items={group.refs}/></section>
}

function DataDialog({stats,close,changed}:{stats:Summary,close:()=>void,changed:()=>void}) {
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [error,setError]=useState('')
  const [rows,setRows]=useState<SheetRow[]>([])
  const [preview,setPreview]=useState<Preview>()
  const {notify}=useApp()
  async function run(action:()=>Promise<void>) {
    setBusy(true);setError('');setStatus('')
    try {await action()}catch(error){setError(message(error))}finally{setBusy(false);setStatus('')}
  }
  function sync() {
    if(!confirm('通过本机飞书 CLI 的当前用户读取校招表、内推与导航。仅替换同步快照，保留手动导入和看板，继续？'))return
    void run(async()=>{
      setStatus('正在连接…')
      const timer=setInterval(()=>{void api<Summary>('campus-summary').then(result=>{if(result.progress)setStatus(result.progress.replace('campus','校招').replace('supplement','补充公告').replace('refs','内推').replace('links','导航'))}).catch(()=>{})},1800)
      try {const next=await api<Summary>('campus-refresh');changed();notify(`已同步 ${format(next.total)} 条公告`)}finally{clearInterval(timer)}
    })
  }
  function load(file?:File) {
    if(!file)return
    setPreview(undefined);setRows([])
    void run(async()=>{
      const items=await campusFile(file)
      if(!items.length)throw Error('未找到公司列，请核对表头。')
      if(new Blob([JSON.stringify(items)]).size>23500000)throw Error('提取内容过大，请分成多个文件。')
      const result=await api<Preview>('campus-import',{rows:items})
      setRows(items);setPreview(result)
    })
  }
  return <Modal title="更新与导入" onClose={()=>{if(!busy)close()}}><div className="stack data-sources">
    <h3 className="line"><Database size={18}/>投迹校招库</h3>
    <p>{stats.at?`上次同步 ${stamp(stats.at)} · 最新公告 ${stats.latest}`:'还没有同步公告。'}　手动导入 {stats.local} 项</p>
    {stats.stats&&stats.counts&&<details><summary>查看数据口径与去重记录</summary><p>主表视图 {format(stats.counts.campus)} 行、补充公告 {stats.counts.supplement} 行、内推表 {stats.counts.refs} 行、导航表 {stats.counts.links} 行。修复错列 {stats.stats.repaired} 行，合并重复公告 {format(stats.stats.duplicate)} 条。按规范化名称归组，企业名不等同于法人。公告可能包含多个岗位，按一条计。</p><p>累计秋招 {format(stats.autumn)} 条，近期公告 {format(stats.recent)} 条，7 天内截止 {stats.closing} 条。内推信息涉及 {stats.refCompanies} 家企业，按码值去重，不保证仍有效。</p></details>}
    <div className="line wrap"><Button icon={RefreshCw} onClick={sync} disabled={busy} className="primary">同步校招数据</Button><a href={source} rel="noreferrer" target="_blank">核对原表 <ExternalLink size={14}/></a></div>
    <small>需本机安装并授权飞书 CLI。按当前可读范围同步到本机，失败保留旧版，不更新个人投递记录。</small>
    <div className="spread wrap"><h3 className="line"><FileSpreadsheet size={18}/>导入招聘表格</h3><div className="line wrap"><a href={jobsBook} target="_blank" rel="noreferrer">2027 校招汇总 <ExternalLink size={14}/></a><a href={book} target="_blank" rel="noreferrer">内推信息汇总 <ExternalLink size={14}/></a></div></div>
    <p>选择有权使用的 XLSX、CSV 或 TSV。表头包含「公司名称」与「投递链接」「内推码」「内推链接」之一，可附岗位、工作地点、批次、更新日期等。会读取所有符合表头的工作表。</p>
    <label className="btn campus-upload"><Upload size={17}/>选取表格并预览<input type="file" hidden disabled={busy} accept=".xlsx,.csv,.tsv" onChange={event=>{load(event.target.files?.[0]);event.target.value=''}}/></label>
    {busy&&<p role="status">{status||'正在处理…'}</p>}{error&&<div className="warning">{error}</div>}
    {preview&&<div className="hint stack"><div>识别 {rows.length} 行，预计新增公告 {preview.notices} 条、内推 {preview.refs} 项，跳过无效行 {preview.ignored} 条。<br/>{preview.examples.join('、')}</div>
      <Button disabled={busy} className="primary" onClick={()=>void run(async()=>{await api('campus-import',{rows,commit:true});changed();notify('已合并到校招库，未修改投递看板')})}>确认合并到校招库</Button></div>}
    <small>表格只在本机解析。仅可查看的内容请在原表核对，内推码未验证有效期。</small>
  </div></Modal>
}

export function Campus() {
  const {show}=useApp()
  const [filter,setFilter]=useState(last)
  const [result,setResult]=useState<Results & {filter:Filter}>()
  const pending=result?.filter!==filter
  const [error,setError]=useState('')
  const [more,setMore]=useState(!!(last.exam||last.sector||last.degree||last.refOnly))
  const [manage,setManage]=useState(false)
  const [previous,remember]=useState<Filter>()
  const top=useRef<HTMLDivElement>(null)
  const stats=result?.summary
  const {tab}=filter
  const notices=tab==='notices',employers=tab==='companies',referrals=tab==='refs'
  const edit=(patch:Partial<Filter>)=>setFilter(current=>({...current,page:1,...patch}))
  const reset=(next:Tab)=>{setFilter(initial(next));setMore(false);remember(undefined)}
  const company=(name:string)=>{remember(filter);setFilter({...initial(),company:name,period:''});setMore(false);document.querySelector('main')?.scrollTo(0,0)}
  useEffect(()=>{
    last=filter
    let valid=true
    setError('')
    const timer=setTimeout(()=>{api<Results>('campus',filter).then(next=>{if(valid)setResult({...next,filter})}).catch(error=>{if(valid)setError(message(error))})},filter.query?180:0)
    return ()=>{clearTimeout(timer);valid=false}
  },[filter])
  const pagination=(page:number)=>{edit({page});top.current?.scrollIntoView({block:'start'})}
  const hint=referrals?'搜索企业或内推码':tab==='links'?'搜索平台、地区或网址':'搜索公司、岗位、专业，如「数据分析 上海 -销售」'
  return <div className="campus-page">
    <div className="campus-hero">
      <div className="line wrap"><h1>投迹校招库</h1><span>{stats?.latest?`公告更新至 ${stats.latest.replaceAll('-','.')}`:'校园招聘 · 实习 · 内推'}</span></div>
      <div className="campus-tabs">{tabs.map(({key,name,metric})=><button key={key} aria-pressed={tab===key} onClick={()=>reset(key)}>
        <span>{name}</span><strong>{stats?format(stats[metric]):'—'}</strong></button>)}</div>
    </div>
    <div className="campus-tools panel" ref={top}>
      <div className="campus-search"><div className="query"><Search size={19}/><input aria-label="搜索校招库" placeholder={hint} maxLength={150} value={filter.query} onChange={event=>edit({query:event.target.value})}/>{filter.query&&<Tool title="清空关键词" onClick={()=>edit({query:''})}><X/></Tool>}</div>
        <Button icon={Database} disabled={!stats} onClick={()=>setManage(true)}>更新与导入</Button></div>
      {(notices||employers)&&<>
        <div className="line wrap campus-selects">
          <Select placeholder="全部批次" options={['秋招','秋招提前批','秋招补招','秋招补录','春招','实习','暑期实习','寒假实习','社招']} value={filter.batch} change={batch=>edit({batch})}/>
          <Select placeholder="毕业届别" options={stats?.cohorts||[]} value={filter.cohort} change={cohort=>edit({cohort})}/>
          <Select placeholder="全部城市" icon={MapPin} options={[...new Set([filter.city,...cities,'昆明','南昌','南宁','哈尔滨','太原','贵阳','石家庄','海口','兰州','长春','全国'].filter(Boolean))]} value={filter.city} change={city=>edit({city})}/>
          <Select placeholder="企业性质" options={['央国企','民企','事业单位','银行','外企','合资','社会机构','社会组织','政府机关']} value={filter.ownership} change={ownership=>edit({ownership})}/>
          <Select placeholder="全部时间" value={filter.period} change={period=>edit({period,sort:period==='7 天内截止'?'截止优先':'最新更新'})} options={['近期','7 天内截止','有截止日','已截止']}/>
          <Button className={more||filter.degree||filter.exam||filter.refOnly||filter.sector?'highlight':''} icon={SlidersHorizontal} onClick={()=>setMore(!more)}>{more?'收起':'更多筛选'}</Button>
          <button className="link" onClick={()=>reset(tab)}>重置</button>
        </div>
        {more&&<div className="line wrap campus-selects">
          <Select placeholder="行业分类" options={stats?.sectors||[]} value={filter.sector} change={sector=>edit({sector})}/>
          <Select placeholder="学历要求" options={['大专','本科','硕士','博士']} value={filter.degree} change={degree=>edit({degree})}/>
          <Select placeholder="笔试安排" options={['含免笔试','有笔试']} value={filter.exam} change={exam=>edit({exam})}/>
          <label className="line mini"><input type="checkbox" checked={filter.refOnly} onChange={event=>edit({refOnly:event.target.checked})}/>仅看有内推</label>
        </div>}
      </>}
      {tab==='links'&&<div className="line wrap campus-selects"><Select value={filter.kind} options={['招聘官网','公共招聘','企业官网','地方招考']} placeholder="全部入口" change={kind=>edit({kind})}/></div>}
    </div>
    {manage&&stats&&<DataDialog stats={stats} close={()=>setManage(false)} changed={()=>{setManage(false);setFilter({...initial(tab),period:''})}}/>}
    {filter.company&&<div className="line wrap campus-company"><Button icon={ChevronLeft} onClick={()=>{setFilter(previous||initial('companies'));setMore(!!(previous?.degree||previous?.sector||previous?.refOnly||previous?.exam));remember(undefined)}}>返回列表</Button><b>{filter.company}</b><button className="link" onClick={()=>edit({company:''})}>取消限定</button></div>}
    <div className="spread campus-summary wrap"><div className="line wrap"><h2>{tabs.find(entry=>entry.key===tab)?.name}</h2><span className="counter">{pending?'…':format(result?.total||0)}{referrals?' 家':''}</span>
      {notices&&stats&&<><button aria-pressed={filter.batch==='秋招'} onClick={()=>edit({batch:filter.batch==='秋招'?'':'秋招'})}>秋招</button>
        <button aria-pressed={filter.batch==='实习'} onClick={()=>edit({batch:filter.batch==='实习'?'':'实习'})}>实习</button>
        <button className="due" aria-pressed={filter.period==='7 天内截止'} onClick={()=>edit(filter.period==='7 天内截止'?{period:'近期',sort:'最新更新'}:{period:'7 天内截止',sort:'截止优先'})}><Clock3 size={14}/> 即将截止</button></>}
      {referrals&&stats&&<small>全库 {stats.codes} 个不同内推码 · {stats.refLinks} 条链接，使用前核对有效期和适用范围</small>}
      {tab==='links'&&<small>打开企业招聘站点与公共招考平台，申请前请核对域名。</small>}
    </div>
    {notices?<Select title="公告排序" options={['最新更新','截止优先']} value={filter.sort} change={sort=>edit({sort})}/>:referrals&&<a href={book} target="_blank" rel="noreferrer">2027 内推汇总 <ExternalLink size={14}/></a>}</div>
    {error?<div className="warning">{error} <button className="link" onClick={()=>edit({})}>重试</button></div>:pending?<div className="loading-list">{[1,2,3].map(number=><div key={number}/>)}</div>:!result?.total?<div className="panel"><Empty icon={BookOpen} title={!stats?.total&&tab!=='links'?'准备你的校招库':'没有符合条件的记录'} note={!stats?.total?'同步校招数据或导入表格，招聘导航无需同步即可使用。':'可以切换到全部时间，或试试更短的关键词。'} action={<div className="line wrap"><Button onClick={()=>setFilter({...initial(tab),period:''})}>查看全部</Button><Button className="primary" onClick={()=>setManage(true)}>更新与导入</Button></div>}/></div>:<>
      {notices?<section className="panel notice-list">{(result.items as Notice[]).map(row=><NoticeRow key={row.job.id} row={row} query={filter.query} onShow={()=>show(row.job)}/>)}</section>:
        <div className="campus-grid">
          {employers&&(result.items as Employer[]).map(item=><button className="panel employer" key={item.company} onClick={()=>company(item.company)}><div className="line"><Badge name={item.company}/><b>{item.company}</b><ChevronRight size={16}/></div><p>{[item.ownership,item.industry].filter(Boolean).join(' · ')||'行业待补充'}</p><div className="spread"><span>{item.count} 条公告 {item.refs>0&&' · 有内推'}</span><small>{item.updated}</small></div></button>)}
          {referrals&&(result.items as RefGroup[]).map(item=><section className="panel employer" key={item.company}><div className="line"><Badge name={item.company}/><b>{item.company}</b>{item.count>0&&<button className="link" onClick={()=>company(item.company)}>{item.count} 条公告 <ChevronRight size={15}/></button>}</div><Codes items={item.refs}/></section>)}
          {tab==='links'&&(result.items as Portal[]).map(item=><a className="panel portal" key={item.url} href={item.url} target="_blank" rel="noreferrer"><Building2 size={21}/><div><b>{item.name}</b><small>{item.kind} · {new URL(item.url).host}</small></div><ArrowUpRight size={17}/></a>)}
        </div>}
      {result.pages>1&&<Pager result={result} go={pagination}/>}
    </>}
    {(notices||employers)&&<p className="campus-foot">近期：有明确截止日且尚未过期，或未注明截止日且近 120 天有更新。每条公告可能包含多个岗位，招聘状态以原公告为准。</p>}
    <CompareBar/>
  </div>
}

function NoticeRow({row,query,onShow}:{row:Notice,query:string,onShow:()=>void}) {
  const {saved}=useApp()
  const {job}=row
  const meta=job.campus!
  const keyword=query.trim().split(/\s+/)[0]
  const roles=job.description.split('\n')[0]
  const start=keyword?roles.toLowerCase().indexOf(keyword.toLowerCase()):-1
  const label=start<0?job.title:<>{start>12?'…':''}{roles.slice(Math.max(0,start-12),start)}<mark>{roles.slice(start,start+keyword.length)}</mark>{roles.slice(start+keyword.length,start+keyword.length+35)}{roles.length>start+keyword.length+35?'…':''}</>
  return <article className="notice-row">
    <button className="notice-main" onClick={onShow}>
      <div className="notice-company"><Badge name={job.company}/><div><b title={job.company}>{job.company}</b><small>{[meta.ownership,meta.industry].filter(Boolean).join(' · ')||'企业招聘'}</small></div></div>
      <div className="notice-job"><b title={roles}>{label}</b><small title={job.city}><MapPin size={13}/>{job.city||'地点未注明'}</small></div>
      <div className="notice-batch"><div className="line mini"><span data-intern={meta.batch.includes('实习')}>{meta.batch}</span>{row.refs>0&&<Ticket size={16} aria-label="有内推"/>}{saved(job)&&<Check size={15}/>}</div><small title={meta.cohort}>{meta.cohort||'届别未注明'}</small></div>
      <div className={'notice-date '+(row.closed?'past':row.closing?'closing':'')}><span>{row.closed?'已截止':job.deadline?job.deadline.slice(5).replace('-','/')+' 截止':!row.recent?'历史公告':meta.until}</span><small>{job.updated?job.updated.slice(2).replaceAll('-','.')+' 更新':'更新日未知'}</small></div>
    </button>
    <div className="line mini notice-actions"><SaveButton item={job}/><Tool title="查看公告" onClick={onShow}><ChevronRight size={17}/></Tool></div>
  </article>
}
function Pager({result,go}:{result:Results,go:(page:number)=>void}) {
  const {page,pages}=result
  const numbers=[...new Set([1,page-1,page,page+1,pages])].filter(value=>value>=1&&value<=pages)
  return <div className="campus-pager line"><Tool title="上一页" disabled={page===1} onClick={()=>go(page-1)}><ChevronLeft/></Tool>{numbers.map((number,index)=><div className="line" key={number}>{index>0&&numbers[index-1]+1<number&&<small>…</small>}<button aria-current={page===number?'page':undefined} onClick={()=>go(number)}>{number}</button></div>)}<Tool disabled={page===pages} title="下一页" onClick={()=>go(page+1)}><ChevronRight/></Tool></div>
}
