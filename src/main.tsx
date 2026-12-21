import '../extension/engine.js'
import { useEffect,useRef,useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bell,CalendarDays,ChevronRight,ChevronsLeft,ChevronsRight,CircleHelp,Compass,FileUser,GraduationCap,HardDrive,Layers3,Menu,PanelTopOpen,Plus,Settings2,Sparkles,WifiOff } from 'lucide-react'
import { workspace, identity, search } from '../shared/model.mjs'
import { api,backup,blankSearch,changed,Context,day,message,progress,same,type Change,type Editor,type Feed,type Job,type Page,type Root,type Search } from './data'
import { Button,Compare,Tool } from './ui'
import { Discover,WatchList } from './Discover'
import { ApplyDialog,JobEditor,DetailDialog } from './Details'
import { Board,Calendar,EventEditor } from './Tracker'
import { AddResume,ImportDialog,Resumes } from './Resumes'
import { Assistant,BackupDialog,Help,PairDialog,Settings } from './Assistant'
import { Shortlist } from './Shortlist'
import { Campus } from './Campus'
import './style.css'
import './campus.css'

const nav=[
  {key:'discover',name:'发现岗位',icon:Compass},{key:'campus',name:'校招库',icon:GraduationCap},{key:'shortlist',name:'智能选岗',icon:Sparkles},{key:'watches',name:'搜索订阅',icon:Bell},
  {key:'board',name:'投递看板',icon:Layers3},{key:'calendar',name:'跟进日历',icon:CalendarDays},
  {key:'resumes',name:'简历档案',icon:FileUser},{key:'assistant',name:'网申助手',icon:PanelTopOpen},
  {key:'settings',name:'偏好设置',icon:Settings2}
] as const
const pageFromHash=()=>nav.find(item=>item.key===location.hash.slice(1))?.key || 'discover'
const readLast=()=>{try {return search.parse(JSON.parse(localStorage.getItem('trail.search') || '{}'))} catch {return blankSearch()}}

function App({initial}:{initial:Root}) {
  const [root,setInfo]=useState(initial)
  const [data,setData]=useState(initial.data)
  const [page,setPage]=useState<Page>(pageFromHash)
  const [modal,open]=useState<Editor|null>(null)
  const [notice,setNotice]=useState('')
  const [failure,setFailure]=useState('')
  const [writing,setWriting]=useState(false)
  const [compare,setCompare]=useState<Job[]>([])
  const [target,setTarget]=useState<Job>()
  const [practice,setPractice]=useState(false)
  const [params,setParams]=useState<Search>(readLast)
  const [feed,setFeed]=useState<Feed>()
  const [busy,setBusy]=useState(false)
  const [compact,setCompact]=useState(localStorage.getItem('trail.rail')==='mini')
  const [mobile,setMobile]=useState(false)
  const [launching,setLaunching]=useState(false)
  const main=useRef<HTMLElement>(null)
  const timer=useRef<number>(0)
  const sequence=useRef(0)
  const revision=useRef(initial.revision)
  const pending=useRef(false)
  const saving=useRef(false)
  const state=useRef(data)
  const saveTimer=useRef<number>(0)
  const resume=data.profiles.find(item=>item.id===data.active)!
  const notify=(text:string)=>{clearTimeout(timer.current);setNotice(text);timer.current=window.setTimeout(()=>setNotice(''),3500)}
  const setRoot=(patch:Partial<Root>)=>setInfo(prior=>({...prior,...patch}))
  const go=(next:Page)=>{setPage(next);location.hash=next;open(null);setMobile(false);main.current?.scrollTo(0,0)}
  async function flush() {
    if(saving.current || !pending.current) return
    saving.current=true
    setWriting(true)
    try {
      while(pending.current) {
        const snapshot=state.current
        const result=await api<{revision:number}>('save',{revision:revision.current,data:snapshot})
        revision.current=result.revision
        pending.current=snapshot!==state.current
      }
      setFailure('')
    } catch(error) {setFailure(message(error))}
    finally {saving.current=false;setWriting(false)}
  }
  function update(change:Change) {
    const proposed=workspace.safeParse(change(state.current))
    if(!proposed.success) {notify('修改未保存：请检查 '+proposed.error.issues[0].path.join('.'));return}
    state.current=proposed.data
    setData(proposed.data)
    pending.current=true
    setWriting(true)
    clearTimeout(saveTimer.current)
    saveTimer.current=window.setTimeout(flush,240)
  }
  useEffect(()=>{
    const before=(event:BeforeUnloadEvent)=>{if(pending.current){event.preventDefault();event.returnValue=true;void flush()}}
    const navigate=()=>{setPage(pageFromHash());open(null);main.current?.scrollTo(0,0)}
    const sync=async()=>{
      if(document.visibilityState==='hidden') {void flush();return}
      try {
        const check=await api<{revision:number,connected:boolean}>('revision')
        setRoot({connected:check.connected})
        if(check.revision!==revision.current && !pending.current) {
          const fresh=await api<Root>('read')
          if(pending.current || fresh.revision<=revision.current) return
          revision.current=fresh.revision;state.current=fresh.data;setData(fresh.data);setInfo(fresh)
          notify('已同步本地工作台')
        }
      } catch {}
    }
    window.addEventListener('beforeunload',before)
    window.addEventListener('hashchange',navigate)
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('focus',sync)
    return ()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('hashchange',navigate);document.removeEventListener('visibilitychange',sync);window.removeEventListener('focus',sync)}
  },[])
  const saved=(item:Job)=>data.jobs.find(other=>same(other,item))
  function put(item:Job,patch:Partial<Job>={},action?:string) {
    const current=state.current.jobs.find(other=>same(other,item))
    const next=changed(current || item,patch,action || (patch.stage?`阶段变为「${patch.stage}」`:current?'更新岗位':'收藏岗位'))
    update(previous=>({...previous,jobs:current?previous.jobs.map(row=>row.id===current.id?next:row):[next,...previous.jobs]}))
    notify(current?'已更新投递记录':'已加入投递看板')
  }
  function remove(item:Job) {
    if(!confirm(`移除「${item.company} · ${item.title}」及其投递记录？已安排的日程将保留。`)) return
    update(previous=>({...previous,jobs:previous.jobs.filter(row=>row.id!==item.id),events:previous.events.map(event=>event.jobId===item.id?{...event,jobId:''}:event)}))
    if(modal?.kind==='detail') open(null)
    notify('已移除')
  }
  function importJobs(items:Job[]) {
    const existing=new Set(state.current.jobs.map(identity))
    const fresh=items.filter(item=>{const key=identity(item);if(existing.has(key))return false;existing.add(key);return true})
    if(fresh.length) update(previous=>({...previous,jobs:[...fresh.map(item=>changed(item,{},'批量收藏')), ...previous.jobs]}))
    notify(`新增 ${fresh.length} 个岗位，跳过 ${items.length-fresh.length} 个重复项`)
  }
  function toggleCompare(item:Job) {
    if(compare.some(other=>same(item,other))) {
      if(compare.length<=2 && modal?.kind==='compare') open(null)
      setCompare(compare.filter(other=>!same(item,other)))
    } else if(compare.length<3) setCompare([...compare,item]);else notify('最多同时比较 3 个岗位')
  }
  async function run(input:Search,refresh=false,append=false) {
    const request=++sequence.current
    setBusy(true)
    setParams(input)
    if(!append) {main.current?.scrollTo(0,0);setFeed(undefined)}
    try {
      const next=await api<Feed>('search',{...input,refresh})
      if(request!==sequence.current) return
      if(append && feed) {
        const ids=new Set(feed.items.map(item=>item.id))
        next.items=[...feed.items,...next.items.filter(item=>!ids.has(item.id))]
      }
      setFeed(next)
      localStorage.setItem('trail.search',JSON.stringify({...input,page:1}))
      return next
    } catch(error) {notify(message(error))}
    finally {if(request===sequence.current)setBusy(false)}
  }
  useEffect(()=>{if(page==='discover' && !feed && !busy) void run(params)},[page])
  async function apply(item?:Job,practice=false) {
    if(launching)return
    setLaunching(true)
    try {
      await api('browser',{action:'open',practice,url:item?.url})
      if(item && !practice) {
        const current=saved(item) || item
        put(current,{stage:current.stage==='已收藏'?'准备中':current.stage,resume:item.resume || resume.id},'打开专用浏览器，待本人提交')
      }
      setTarget(item);setPractice(practice);go('assistant')
      notify('专用浏览器已打开，进入表单后回来扫描')
    } catch(error) {notify(message(error))}
    finally {setLaunching(false)}
  }
  const due=data.events.filter(task=>!task.done && task.time.slice(0,10)<=day()).length
  const profileProgress=progress(resume)
  const navigation=(item:typeof nav[number])=>{
    const Icon=item.icon
    const count=item.key==='board'?data.jobs.length:item.key==='watches'?data.watches.length:item.key==='calendar'?due:0
    return <button key={item.key} aria-current={page===item.key?'page':undefined} title={item.name} onClick={()=>go(item.key)}><Icon/><span>{item.name}</span>{count>0&&<small>{count}</small>}</button>
  }
  return <Context.Provider value={{root,data,resume,page,modal,open,go,notify,update,put,remove,saved,compare,toggleCompare,clearCompare:()=>setCompare([]),apply,target,practice,setRoot,run,params,feed,busy,importJobs,show:item=>open({kind:'detail',job:item})}}>
    <div className={`shell ${compact?'compact':''} ${mobile?'mobile':''}`}>
      {mobile&&<button aria-label="收起导航" className="scrim" onClick={()=>setMobile(false)}/>}
      <aside className="rail"><button className="brand" onClick={()=>go('discover')}><img src="/mark.svg" alt=""/><b>投迹</b><span>ApplyTrail</span></button>
        <nav><label>求职空间</label>{nav.slice(0,6).map(navigation)}<label>申请工具</label>{nav.slice(6,8).map(navigation)}</nav>
        <div className="rail-bottom">
          <button className="profile-card" onClick={()=>go('resumes')}><span className="spread"><FileUser size={17}/>档案完整度 <b>{profileProgress}%</b></span><div className="meter"><i style={{width:profileProgress+'%'}}/></div><span>{profileProgress===100?'查看我的档案':'完善简历，开启匹配'}<ChevronRight size={14}/></span></button>
          <nav>{navigation(nav[8])}<button onClick={()=>open({kind:'help'})} title="使用指南"><CircleHelp/><span>使用指南</span></button></nav>
          <div className="rail-user"><button className="avatar" onClick={()=>go('resumes')} aria-label="个人资料">{resume.name.slice(-2)||<FileUser size={19}/>}</button><div><b>{resume.name||'本地用户'}</b><small><i/>{writing?'保存中…':failure?'保存失败':'本地工作区'}</small></div><Tool title={compact?'展开导航':'折叠导航'} onClick={()=>{setCompact(!compact);localStorage.setItem('trail.rail',compact?'full':'mini')}}>{compact?<ChevronsRight/>:<ChevronsLeft/>}</Tool></div>
        </div>
      </aside>
      <main ref={main}><header className="top"><div className="line"><button className="mobile-toggle" aria-label="展开导航" onClick={()=>setMobile(true)}><Menu/></button><span className="crumb">我的工作台</span><ChevronRight className="crumb" size={14}/><b>{nav.find(item=>item.key===page)?.name}</b></div>
        <div className="line top-actions"><button className="system-status" title="数据与隐私" onClick={()=>go('settings')}><HardDrive size={15}/>{writing?'正在保存':failure?'未能保存':'本地保存'}</button>
          <Tool title="跟进提醒" onClick={()=>go('calendar')}><Bell/>{due>0&&<i/>}</Tool><Button className="primary" icon={Plus} onClick={()=>open({kind:'job'})}>添加岗位</Button></div></header>
        {failure&&<div className="warning line wrap"><WifiOff size={16}/>{failure}<Button onClick={flush}>重试</Button><Button onClick={()=>backup(data)}>导出草稿</Button></div>}
        <div className="content" key={page}>
          {page==='discover'?<Discover/>:page==='campus'?<Campus/>:page==='shortlist'?<Shortlist/>:page==='board'?<Board/>:page==='resumes'?<Resumes/>:page==='assistant'?<Assistant/>:page==='calendar'?<Calendar/>:page==='watches'?<WatchList/>:<Settings/>}
        </div>
      </main>
      {modal&&<Dialogs editor={modal}/>}
      {!modal && notice&&<div className="toast" role="status">{notice}</div>}
      {modal&&notice&&<Notice text={notice}/>}
      {launching&&!modal&&<div className="toast">正在打开专用浏览器…</div>}
    </div>
  </Context.Provider>
}

function Notice({text}:{text:string}) {
  useEffect(()=>{
    const line=document.createElement('div')
    line.className='toast';line.setAttribute('role','status');line.textContent=text
    document.querySelector('dialog')?.append(line)
    return ()=>line.remove()
  },[text])
  return null
}
function Dialogs({editor}:{editor:Editor}) {
  switch(editor.kind) {
    case 'job':return <JobEditor item={editor.job}/>
    case 'event':return <EventEditor editor={editor}/>
    case 'apply':return <ApplyDialog item={editor.job}/>
    case 'detail':return <DetailDialog item={editor.job}/>
    case 'compare':return <Compare/>
    case 'addResume':return <AddResume/>
    case 'import':return <ImportDialog/>
    case 'pair':return <PairDialog/>
    case 'backup':return <BackupDialog/>
    case 'help':return <Help/>
  }
}
const host=createRoot(document.getElementById('root')!)
api<Root>('read').then(initial=>host.render(<App initial={initial}/>)).catch(error=>host.render(<div className="empty"><h2>无法连接投迹</h2><p>{message(error)}</p><Button onClick={()=>location.reload()}>重新连接</Button></div>))
