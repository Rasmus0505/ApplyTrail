import { useEffect,useMemo,useRef,useState } from 'react'
import { ArrowRight,ArrowUpDown,Bell,BellPlus,Bookmark,BriefcaseBusiness,Check,ChevronDown,ChevronRight,ExternalLink,GitCompareArrows,MapPin,RefreshCw,Search as SearchIcon,SlidersHorizontal,Trash2,X } from 'lucide-react'
import { sources,domestic,subscription } from '../shared/model.mjs'
import { cities,degreeOf } from '../shared/agent.mjs'
import { blankSearch,matched,now,same,stamp,uid,useApp,type Job,type Search,type Watch } from './data'
import { Button,CompareBar,Empty,Field,Logo,Modal,SaveButton,SectionTitle,Select,Tool } from './ui'
import { Detail } from './Details'
import { CampusEntry } from './Campus'

const company=sources as Record<string,string>
const topics=['产品经理','数据分析','AI 产品','设计实习','前端开发']
const categories=['全部岗位','实习','校招','社招']
const names=(values:string[])=>values.map(key=>company[key]).join('、')
const signature=(params:Search)=>[params.query,params.city,params.type,params.exclude,[...params.sources].sort().join(',')].join('|')
export function Discover() {
  const {feed,busy,run,params,importJobs,update,notify,data,resume,show,go}=useApp()
  const [query,setQuery]=useState(params.query)
  const [filter,setFilter]=useState<Search>()
  const [sort,setSort]=useState('综合排序')
  const [selected,choose]=useState('')
  const [count,setCount]=useState(14)
  const [status,setStatus]=useState(false)
  const searchBox=useRef<HTMLInputElement>(null)
  const listing=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey) && event.key.toLowerCase()==='k' && !document.querySelector('dialog')) {event.preventDefault();searchBox.current?.focus();searchBox.current?.select()}
    }
    window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key)
  },[])
  const items=useMemo(()=>{
    const list=[...(feed?.items || [])]
    if(sort==='最新更新') list.sort((left,right)=>right.updated.localeCompare(left.updated))
    if(sort==='匹配优先') {
      const ratios=new Map(list.map(item=>[item.id,matched(item,resume).ratio??-1]))
      list.sort((left,right)=>ratios.get(right.id)!-ratios.get(left.id)!)
    }
    return list
  },[feed,sort,resume])
  const item=items.find(row=>row.id===selected)||items[0]
  const watch=data.watches.find(row=>signature(row)===signature(params))
  const searchNow=(patch:Partial<Search>={},refresh=false)=>{
    const next={...params,query,...patch,page:1}
    setQuery(next.query);setCount(14);choose('');setStatus(false)
    void run(next,refresh)
  }
  function subscribe() {
    if(!feed)return
    if(watch) {
      if(!confirm('取消这组搜索订阅？'))return
      update(current=>({...current,watches:current.watches.filter(row=>row.id!==watch.id)}));notify('已取消订阅');return
    }
    const entry=subscription.parse({...params,page:1,seen:items.map(row=>row.id),id:uid(),checked:now()})
    update(current=>({...current,watches:[entry,...current.watches]}));notify('已订阅，可在「搜索订阅」检查新岗位')
  }
  const failed=feed?.status.filter(row=>row.error) || []
  const scanned=feed?.status.reduce((total,row)=>total+row.scanned,0) || 0
  const more=feed?.status.some(row=>row.more)
  const hasConditions=params.query || params.city || params.type || params.exclude || names(params.sources)!==names(domestic)
  const selectedType=params.type || feed?.plan.type
  const activeCity=params.city || (feed?.plan.locations || []).join('、')
  const loadMore=()=>{if(count>=items.length) void run({...params,page:params.page+1},false,true);setCount(count+14)}
  return <>
    <section className="hero">
      <div className="hero-main"><h1>下一站，去哪里？</h1><p>告诉我你想做什么，我来帮你找岗位。</p>
        <form className="query" onSubmit={event=>{event.preventDefault();searchNow()}}><SearchIcon size={21}/>
          <input ref={searchBox} aria-label="搜索岗位" maxLength={180} placeholder="比如：帮我找上海的产品实习，不要游戏" value={query} onChange={event=>setQuery(event.target.value)}/>
          {query?<Tool title="清空搜索" onClick={()=>{setQuery('');searchBox.current?.focus()}}><X size={16}/></Tool>:<kbd>Ctrl K</kbd>}
          <button className="search-button" type="submit">搜索 <ArrowRight size={17}/></button></form>
        <div className="topics"><span>试试</span>{topics.map(topic=><button key={topic} onClick={()=>searchNow({query:topic,city:'',type:''})}>{topic}</button>)}</div>
      </div>
    </section>
    <CampusEntry query={query}/>
    <section className="search-toolbar"><div className="tabs" aria-label="招聘类型">{categories.map((type,index)=><button key={type} className={(index?selectedType===type:!selectedType)?'active':''} onClick={()=>searchNow({type:index?type:'',query:query.replace(/实习生?|应届生?|社招|校招|全职|\bintern\b/gi,'').trim()})}>{type}</button>)}</div>
      <div className="line filters">
        <Select icon={MapPin} value={activeCity} change={city=>searchNow({city,query:city?query:cities.reduce((text,name)=>text.replaceAll(name,''),query),type:selectedType,sources:city==='海外'?Object.keys(company).filter(key=>!domestic.includes(key)):params.sources})} options={[...new Set([...(activeCity?[activeCity]:[]),...cities])]} placeholder="全部城市"/>
        <Button icon={SlidersHorizontal} onClick={()=>setFilter({...params,query})} className={params.exclude || names(params.sources)!==names(domestic)?'highlight':''}>筛选{params.exclude?' · 1':''}</Button>
        <Button icon={watch?Check:BellPlus} className="subscribe" onClick={subscribe} disabled={!feed||busy||failed.length===feed.status.length}>{watch?'已订阅':'订阅搜索'}</Button>
      </div></section>
    {filter&&<Modal title="筛选岗位" onClose={()=>setFilter(undefined)}>
      <div className="stack"><div className="spread"><h3>岗位来源</h3><div className="line"><button className="link" onClick={()=>setFilter({...filter,sources:domestic})}>国内</button><button className="link" onClick={()=>setFilter({...filter,sources:Object.keys(company).filter(key=>!domestic.includes(key))})}>海外</button><button className="link" onClick={()=>setFilter({...filter,sources:Object.keys(company)})}>全选</button></div></div>
      <div className="choices">{Object.entries(company).map(([key,name])=><button key={key} className={filter.sources.includes(key)?'active':''} onClick={()=>setFilter({...filter,sources:filter.sources.includes(key)?filter.sources.filter(value=>value!==key):[...filter.sources,key]})}>{name} {filter.sources.includes(key)&&<Check size={14}/>}</button>)}</div>
      <Field label="搜索词" max={180} value={filter.query} change={query=>setFilter({...filter,query})} placeholder="海外岗位建议用英文搜索"/>
      <div className="fields"><Field label="城市 · 可用逗号分隔" placeholder="北京，上海" value={filter.city} change={city=>setFilter({...filter,city})}/><Field label="排除公司、岗位或部门关键词" placeholder="销售，游戏" value={filter.exclude} change={exclude=>setFilter({...filter,exclude})}/></div>
      <div className="spread"><Select placeholder="全部类型" value={filter.type} options={categories.slice(1)} change={type=>setFilter({...filter,type})}/><button className="link" onClick={()=>setFilter(blankSearch())}>恢复默认</button></div>
      <p className="muted">国内来源使用官网搜索，海外来源按英文关键词本地过滤。每个来源每页最多 40 条，可继续翻页。</p>
      <Button className="primary" disabled={!filter.sources.length} onClick={()=>{searchNow(filter);setFilter(undefined)}}>查看岗位</Button></div>
    </Modal>}
    <div className="results-bar"><div className="line wrap"><h2>{params.query?'搜索结果':'岗位推荐'}</h2><span className="counter">{feed?items.length:'…'}</span>
      <button className={`source-info ${failed.length?'has-error':''}`} onClick={()=>setStatus(!status)}><i/>{busy?'正在搜索':failed.length?`${failed.length} 个来源异常`:`${feed?.status.length||params.sources.length} 个招聘源`}<ChevronDown size={14}/></button>
      <Tool title="刷新招聘源" disabled={busy} onClick={()=>searchNow({},true)}><RefreshCw size={15} className={busy?'spin':''}/></Tool>
      {hasConditions&&<button className="link" onClick={()=>searchNow(blankSearch())}>清除条件</button>}</div>
      <Select icon={ArrowUpDown} value={sort} title="排序" change={value=>{setSort(value);choose('');setCount(14);if(value==='匹配优先'&&!resume.skills&&!resume.original)notify('先补充简历经历或技能，才能获得匹配依据')}} options={['综合排序','最新更新','匹配优先']}/>
    </div>
    {status&&<div className="panel source-panel"><div className="spread"><b>本页检索 {scanned} 条</b><small>{feed&&stamp(feed.at)} · 第 {params.page} 页</small></div>
      <div className="line wrap">{feed?.status.map(row=><span className={'tag '+(row.error?'warn':'')} key={row.source}>{company[row.source]} · {row.error || `${row.count} / ${row.scanned}`}</span>)}</div>
      <p>关键词：{feed?.plan.keyword||'不限'}　城市：{activeCity||'不限'}　类型：{selectedType||'不限'}　排除：{feed?.plan.excluded.join('、')||'无'}。综合排序交替展示各官网结果，匹配优先按简历关键词覆盖率排序。<button className="link" onClick={()=>go('shortlist')}>用这些条件智能选岗 →</button></p>
      <div className="line wrap"><b>其他官网</b>{Object.entries({'字节校招':'https://jobs.bytedance.com/campus/position','腾讯校招':'https://join.qq.com/post.html','百度':'https://talent.baidu.com/','京东':'https://campus.jd.com/','小红书':'https://job.xiaohongshu.com/','牛客':'https://www.nowcoder.com/'}).map(([name,url])=><a key={name} href={url} target="_blank" rel="noreferrer">{name}<ExternalLink size={13}/></a>)}</div><p>以上站点未自动采集，可在官网打开详情后使用扩展收录。</p>
    </div>}
    {busy && !feed?<div className="loading-list">{[1,2,3,4].map(number=><div key={number}/>)}</div>:!items.length?<div className="panel"><Empty icon={SearchIcon} title={!feed||failed.length===feed.status.length?'暂时连不上招聘源':'这一页没有合适的岗位'} note="试试缩短关键词、切换招聘源，或放宽城市和类型限制。" action={<div className="line"><Button onClick={()=>searchNow(blankSearch())}>恢复默认</Button><Button className="primary" onClick={()=>more?loadMore():searchNow({},true)} disabled={busy}>{more?'继续找下一页':'重新搜索'}</Button></div>}/></div>:
      <div className="results" ref={listing}>
        <div className="job-list">{items.slice(0,count).map(row=><JobCard key={row.id} row={row} active={item?.id===row.id} select={()=>{
          if(matchMedia('(max-width: 980px)').matches){show(row);return}
          choose(row.id)
          if((listing.current?.getBoundingClientRect().top || 0)<-160) document.querySelector('.sticky-detail')?.scrollTo(0,0)
        }}/>) }
          {(count<items.length || more)&&<Button className="load" disabled={busy} onClick={loadMore} icon={ChevronDown}>{busy?'正在搜索…':count<items.length?'查看更多岗位':'搜索下一页'}</Button>}
          <Button icon={Bookmark} onClick={()=>importJobs(items.slice(0,count))}>收藏当前显示的 {Math.min(count,items.length)} 个岗位</Button>
        </div>
        <div className="sticky-detail" key={item.id}><Detail item={item}/></div>
      </div>}
    <CompareBar/>
  </>
}

function JobCard({row,active,select}:{row:Job,active:boolean,select:()=>void}) {
  const {compare,toggleCompare,resume}=useApp()
  const compared=compare.some(other=>same(other,row))
  const info=useMemo(()=>matched(row,resume),[row,resume])
  const tags=[row.degree && row.degree!=='不限'?row.degree:degreeOf(row.requirements),row.years&&row.years!=='不限'?row.years.replace('工作经验',''):null,...info.needs].filter(Boolean).slice(0,3)
  return <article tabIndex={0} className={'job-card '+(active?'selected':'')} onKeyDown={event=>{if(event.target===event.currentTarget&&event.key==='Enter')select()}} onClick={select}>
    <div className="job-top"><Logo item={row}/><div className="job-name"><h3 title={row.title}>{row.title}</h3><p>{row.company}{row.team&&<> <span>·</span> {row.team}</>}</p></div><SaveButton item={row}/></div>
    <div className="location"><MapPin size={14}/><span title={row.city}>{row.city||'地点未注明'}</span><i/><BriefcaseBusiness size={14}/>{row.type}{info.ratio!=null&&<b>覆盖 {info.ratio}%</b>}</div>
    <div className="spread card-foot"><div className="tags">{tags.map(tag=><span key={tag}>{tag}</span>)}</div><button className={'compare-link '+(compared?'active':'')} onClick={event=>{event.stopPropagation();toggleCompare(row)}}>{compared?<Check size={14}/>:<GitCompareArrows size={14}/>}{compared?'已选':'对比'}</button></div>
  </article>
}

export function WatchList() {
  const {data,go,run,update,busy,show,notify}=useApp()
  const [changes,setChanges]=useState<Record<string,Job[]>>({})
  const [warning,setWarning]=useState('')
  async function check(row:Watch) {
    const feed=await run(row,true)
    if(!feed)return
    const failed=feed.status.filter(status=>status.error)
    setWarning(failed.length?`${names(failed.map(status=>status.source))} 查询失败，未将失败的来源计入本次结果。`:'')
    if(failed.length===row.sources.length)return
    const latest=feed.items.filter(item=>!row.seen.includes(item.id))
    setChanges(previous=>({...previous,[row.id]:latest}))
    update(current=>({...current,watches:current.watches.map(item=>item.id===row.id?{...item,checked:now(),seen:[...new Set([...feed.items.map(job=>job.id),...item.seen])].slice(0,3000)}:item)}))
    notify(`发现 ${latest.length} 个未见过的岗位`)
  }
  return <><SectionTitle title="搜索订阅" note="保存一组搜索条件，手动检查各官网第一页的新岗位。" actions={<Button className="primary" icon={SearchIcon} onClick={()=>go('discover')}>发现岗位</Button>}/>
    {warning&&<div className="warning">{warning}</div>}
    {!data.watches.length?<div className="panel"><Empty title="还没有搜索订阅" icon={Bell} note="在发现岗位中进行一次搜索，点击「订阅搜索」即可保存条件。" action={<Button onClick={()=>go('discover')}>去搜索</Button>}/></div>:<div className="stack">{data.watches.map(row=><section key={row.id} className="panel padded stack">
      <div className="spread wrap"><div><h3>{[row.query||'全部岗位',row.type,row.city].filter(Boolean).join(' · ')}</h3><p>{names(row.sources)} {row.exclude&&`· 排除 ${row.exclude}`} · {stamp(row.checked)} 检查</p></div>
        <div className="line"><Button onClick={()=>{void run(row);go('discover')}}>查看全部</Button><Button className="primary" disabled={busy} icon={RefreshCw} onClick={()=>check(row)}>检查更新</Button>
          <Tool title="删除订阅" onClick={()=>{if(confirm('删除这条订阅？'))update(current=>({...current,watches:current.watches.filter(item=>item.id!==row.id)}))}}><Trash2/></Tool></div></div>
      {changes[row.id]&&<div><b>本次新增 {changes[row.id].length}</b>{changes[row.id].map(item=><button key={item.id} onClick={()=>show(item)} className="result-line"><Logo item={item}/><b>{item.title}</b><small>{item.company} · {item.city}</small><ChevronRight size={15}/></button>)}</div>}
    </section>)}</div>}
  </>
}
