import { useEffect,useState } from 'react'
import { ArrowUpRight,BriefcaseBusiness,CalendarPlus,Check,Clock3,ExternalLink,FilePenLine,FileText,GitCompareArrows,GraduationCap,MapPin,Pencil,Sparkles } from 'lucide-react'
import { draftFor,degreeOf,yearsOf,directionChoices } from '../shared/agent.mjs'
import { job,stages,chooseDirection } from '../shared/model.mjs'
import { api,day,download,matched,message,same,shift,stamp,uid,useApp,type Job } from './data'
import { Button,CopyButton,Empty,Field,Logo,Modal,ResumePick,SaveButton,Select,Tool } from './ui'
import { Referral } from './Campus'

export function DetailDialog({item}:{item:Job}) {
  return <Modal title={item.campus&&!item.id.includes(':role:')?'招聘公告':'岗位详情'} wide><Detail key={item.id} item={item} full/></Modal>
}
function CampusAge({item}:{item:Job}) {
  if(!item.campus||item.deadline||item.updated>=shift(day(),-120))return null
  return <div className="warning">历史公告，缺少明确截止日。请在招聘网站确认本批次是否仍接受申请。</div>
}

function DirectionPicker({item}:{item:Job}) {
  const {show,notify}=useApp()
  const [value,edit]=useState('')
  const choices=directionChoices(item.description.split('\n')[0])
  const filtered=choices.filter(name=>name.toLowerCase().includes(value.trim().toLowerCase())).slice(0,16)
  function focus() {
    try {show(chooseDirection(item,value));document.querySelector('dialog')?.scrollTo(0,0)}
    catch {notify('请填写 2 至 80 个字符的岗位名称')}
  }
  return <details className="direction-picker"><summary>从公告中选择具体岗位</summary>
    <p>按分隔符提取的片段可能包含专业或地点，请先对照原公告。确定后可单独匹配、收藏和准备材料。</p>
    <div className="line"><input aria-label="目标岗位名称" value={value} maxLength={80} placeholder="选择下方片段或输入准确的岗位名" onChange={event=>edit(event.target.value)}/><Button className="primary" disabled={value.trim().length<2} onClick={focus}>按此岗查看</Button></div>
    <div className="line wrap">{filtered.map(name=><button className="tag" key={name} onClick={()=>edit(name)}>{name}</button>)}</div>
  </details>
}

const tabs=['职位详情','匹配分析','申请材料','跟进记录']
export function Detail({item,full=false}:{item:Job,full?:boolean}) {
  const {saved,open,put,compare,toggleCompare,notify,resume,data}=useApp()
  const current=saved(item)
  const [loaded,setLoaded]=useState<Job>()
  const [error,setError]=useState('')
  const [tab,setTab]=useState(0)
  const [profileId,setProfile]=useState(current?.resume||resume.id)
  const [refreshing,setRefreshing]=useState(false)
  const profile=data.profiles.find(row=>row.id===profileId)||resume
  const base=current || item
  const row=loaded&&loaded.id===base.id?{...base,requirements:loaded.requirements,description:loaded.description,updated:loaded.updated,years:loaded.years}:base
  const compared=compare.some(other=>same(other,row))
  const info=matched(row,profile)
  const canRefresh=/^(netease|tencent):/.test(row.id)
  useEffect(()=>{
    if(item.source!=='tencent'||item.requirements)return
    let canceled=false
    api<Job>('detail',{id:item.id}).then(result=>{if(!canceled)setLoaded(result)}).catch(()=>{if(!canceled)setError('未取得完整要求，请在官网核对。')})
    return ()=>{canceled=true}
  },[item.id])
  async function refresh() {
    setRefreshing(true)
    try {
      const next=await api<Job>('detail',{id:row.id})
      const diff=next.requirements!==row.requirements || next.description!==row.description
      if(current && diff && !confirm('官网内容有变化，用最新的岗位职责与要求替换当前记录？'))return
      setLoaded(next);setError('')
      if(current && diff) put(current,{requirements:next.requirements,description:next.description,updated:next.updated,years:next.years},'同步官网岗位信息')
      notify(diff?'已读取最新岗位信息':'官网仍返回该岗位，正文未变')
    } catch {setError('暂时无法核验，可能已下架或网络异常。')}
    finally {setRefreshing(false)}
  }
  const degree=(row.degree && row.degree!=='不限'?row.degree:degreeOf(row.requirements)) || '学历未注明'
  const years=row.years || (yearsOf(row.requirements)?`${yearsOf(row.requirements)} 年经验`:'')
  const previous=data.jobs.filter(other=>other.company===row.company && !same(other,row) && other.stage!=='已结束')
  return <article className={'detail '+(full?'full':'')}>
    <div className="detail-head">
      <div className="spread"><div className="line"><Logo item={row}/><div><div className="line company-title"><b>{row.company}</b>{row.team&&<small>{row.team}</small>}</div><small>{row.updated?`${row.updated} 更新`:row.saved?`${stamp(row.saved)} 收藏`:'手动录入'}</small></div></div>
        <div className="line mini">{row.url&&<a className="tool" aria-label={row.campus?.channel||'官网详情'} title={row.campus?.channel||'官网详情'} target="_blank" rel="noreferrer" href={row.url}><ExternalLink size={17}/></a>}<SaveButton item={row}/></div></div>
      <h2>{row.title}</h2>
      <div className="meta"><span><MapPin/>{row.city || '地点未注明'}</span>{row.type&&<span><BriefcaseBusiness/>{row.type}</span>}<span><GraduationCap/>{degree}</span>{years&&<span><Clock3/>{years}</span>}{row.salary&&<b>{row.salary}</b>}</div>
      <div className="detail-actions"><Button className="primary" onClick={()=>open(row.url?{kind:'apply',job:{...row,resume:profile.id}}:{kind:'job',job:row})}>{row.url?'开始网申':'补充申请链接'}<ArrowUpRight size={17}/></Button>
        <Button className={compared?'highlight':''} icon={compared?Check:GitCompareArrows} onClick={()=>toggleCompare(row)}>{compared?'已加入对比':'加入对比'}</Button>
        {current&&<Tool title="编辑岗位" onClick={()=>open({kind:'job',job:current})}><Pencil/></Tool>}
      </div>
    </div>
    <div className="tabs sub-tabs">{tabs.map((name,index)=><button key={name} className={tab===index?'active':''} onClick={()=>setTab(index)}>{index===1&&<Sparkles size={14}/>}{name}</button>)}</div>
    <div className="detail-body">
      {error&&<div className="warning">{error}</div>}
      {tab===0&&<>
        {row.campus&&<div className="hint spread wrap"><span>{row.campus.channel} · {row.id.includes(':role:')?'已指定岗位，工作地点与要求仍为公告范围。':'一条公告可能含多个岗位，请核实要求和开放状态。'}</span>{row.campus.announcement&&<a href={row.campus.announcement} target="_blank" rel="noreferrer">原公告 <ExternalLink size={14}/></a>}</div>}
        {row.campus&&!row.id.includes(':role:')&&<DirectionPicker item={row}/>}
        <CampusAge item={row}/>
        <Referral job={row}/>
        {row.deadline&&<div className="hint">申请截止：{row.deadline} {row.deadline<day()?'· 已过期':''}</div>}
        {row.description&&<Description title={row.campus?'招聘方向与说明':'岗位职责'} value={row.description}/>}
        {row.requirements&&<Description title={row.campus?'专业与岗位要求':'任职要求'} value={row.requirements}/>}
        {!row.description&&!row.requirements&&<Empty title="还没有岗位正文" note="粘贴岗位描述，才能对照简历分析。" action={<Button onClick={()=>open({kind:'job',job:row})}>补充信息</Button>}/>}
        {info.needs.length>0&&<div className="block"><h3>岗位关键词</h3><div className="tags wrap">{info.needs.map(skill=><span key={skill}>{skill}</span>)}</div></div>}
        <div className="spread wrap"><small>{row.url?new URL(row.url).hostname:'本机记录'}</small>{canRefresh&&<button className="link" disabled={refreshing} onClick={refresh}>{refreshing?'核验中…':'核验官网内容'}</button>}</div>
      </>}
      {(tab===1||tab===2)&&<div className="spread"><b>对照简历</b><ResumePick value={profile.id} change={setProfile}/></div>}
      {tab===1&&<>
        <div className="coverage"><div className="spread"><b>关键词覆盖</b><strong>{info.ratio==null?'—':info.ratio+'%'}</strong></div><div className="meter"><i style={{width:`${info.ratio||0}%`}}/></div>
          <p>可追溯 {info.matches.length} / {info.needs.length} 项。仅依据简历原文与技能词，不代表录取概率。</p></div>
        {info.flags.map(flag=><div key={flag} className="warning">{flag}</div>)}
        {previous.length>0&&<div className="warning">同一公司还有 {previous.length} 条记录，注意志愿上限与优先级。</div>}
        {info.ratio==null&&<ResumeGuide empty={!info.needs.length}/>}
        {info.matches.length>0&&<div className="block"><h3>匹配证据</h3>{info.matches.map(hit=><details key={hit.skill}><summary>{hit.skill} <small>来自 {hit.origin}</small></summary><p>岗位：{hit.context}</p><p>简历：{hit.quote}</p></details>)}</div>}
        {info.missing.length>0&&<div className="block"><h3>简历中未找到</h3><p>点开查看岗位原句，仅在确有相关经历时补充。</p>{info.missing.map(hit=><details key={hit.skill}><summary>{hit.skill}</summary><p>{hit.context}</p></details>)}</div>}
        <Button icon={FileText} onClick={()=>setTab(2)}>准备申请材料</Button>
      </>}
      {tab===2&&<Materials key={profile.id} item={row} profileId={profile.id}/>}
      {tab===3&&<Tracking item={row}/>}
    </div>
  </article>
}
function Description({title,value}:{title:string,value:string}) {
  const clean=value.trim().replace(/^(岗位职责|职位描述|岗位要求|任职要求|职责描述|工作职责)\s*[：:]?\s*/,'')
  return <section className="block"><h3>{title}</h3><div className="description">{clean.split(/\n+/).map((line,index)=><p key={index}>{line}</p>)}</div></section>
}
function ResumeGuide({empty}:{empty:boolean}) {
  const {go}=useApp()
  return <div className="hint">{empty?'未提取到可比较的关键词，请核对职位详情。':<>还没有简历证据。<button className="link" onClick={()=>go('resumes')}>完善简历 →</button></>}</div>
}
function Materials({item,profileId}:{item:Job,profileId:string}) {
  const {root,data,put,notify,resume,go}=useApp()
  const profile=data.profiles.find(row=>row.id===profileId)||resume
  const [kind,setKind]=useState<'draft'|'interview'>('draft')
  const [drafts,change]=useState({draft:item.draft,interview:item.interview})
  const [answer,setAnswer]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const value=drafts[kind]
  const label=kind==='draft'?'求职信':'模拟面试'
  const edit=(text:string)=>change({...drafts,[kind]:text})
  async function ai(mode:'draft'|'interview'|'feedback') {
    if(!root.ai.ready){go('settings');return}
    if(!confirm(`将岗位、简历中的技能、简介、教育和经历${mode==='feedback'?'及回答':''}发送至 ${new URL(root.ai.base).host}。请确认内容不含敏感信息，继续？`))return
    setBusy(true)
    try {
      const result=await api<{text:string}>('generate',{kind:mode,job:item,profile,answer:mode==='feedback'?value.slice(0,4500)+'\n'+answer:undefined})
      if(mode==='feedback')setFeedback(result.text);else edit(result.text)
    }catch(error){notify(message(error))}finally{setBusy(false)}
  }
  return <div className="stack"><div className="line"><Button disabled={busy} onClick={()=>setKind('draft')} className={kind==='draft'?'highlight':''}>求职信</Button><Button disabled={busy} onClick={()=>setKind('interview')} className={kind==='interview'?'highlight':''}>模拟面试</Button></div>
    <div className="line wrap"><Button disabled={busy} onClick={()=>{if(!value||confirm('替换当前编辑内容？'))edit(draftFor(item,profile,kind))}} icon={FilePenLine}>本地起草</Button><Button icon={Sparkles} disabled={busy} onClick={()=>ai(kind)}>{busy?'生成中…':root.ai.ready?'AI 生成':'配置 AI'}</Button></div>
    <Field label={label+' · 可编辑，保存后绑定该岗位'} value={value} multiline rows={10} change={edit} placeholder="根据岗位原文和简历证据生成；发送前请逐句核实。"/>
    <div className="line wrap"><Button className="primary" disabled={busy} onClick={()=>put(item,{...drafts,resume:profile.id},`保存申请材料 · ${profile.label}`)}>保存材料</Button><CopyButton value={value} label="复制"/><Button disabled={!value} onClick={()=>download(`${item.company}-${label}.txt`,value,'text/plain')}>导出</Button></div>
    {kind==='interview'&&<><Field label="模拟作答" value={answer} multiline max={7000} change={setAnswer}/><Button disabled={!answer||busy} onClick={()=>ai('feedback')}>请求 AI 点评</Button>{feedback&&<p className="preserve">{feedback}</p>}</>}
  </div>
}
function Tracking({item}:{item:Job}) {
  const {open,put,saved,remove,data}=useApp()
  const [notes,edit]=useState(item.notes)
  return <><div className="spread wrap"><Select title="投递阶段" value={item.stage} options={stages} change={stage=>put(item,{stage})}/><Button icon={CalendarPlus} onClick={()=>{if(!saved(item))put(item);open({kind:'event',jobId:item.id})}}>安排跟进</Button></div>
    <Field label="联系人与跟进备注" value={notes} change={edit} multiline/>
    <div className="spread"><Button onClick={()=>put(item,{notes},'更新跟进备注')}>保存备注</Button>{saved(item)&&<button className="link danger" onClick={()=>remove(item)}>移除记录</button>}</div>
    {data.events.filter(event=>event.jobId===item.id).map(event=><button className="result-line" key={event.id} onClick={()=>open({kind:'event',task:event})}><CalendarPlus size={16}/>{event.title} · {stamp(event.time)}</button>)}
    <h3>时间线</h3>{item.history.map((event,index)=><div className="line" key={index}><small>{stamp(event.at)}</small>{event.action}</div>)}{!item.history.length&&<p>还没有跟进记录。</p>}</>
}

export function ApplyDialog({item}:{item:Job}) {
  const {apply,data,saved,put,resume,open}=useApp()
  const [profileId,setProfile]=useState(item.resume||resume.id)
  const [busy,setBusy]=useState(false)
  const profile=data.profiles.find(row=>row.id===profileId)||resume
  const current=saved(item) || item
  const target=new URL(item.url)
  const secure=target.protocol==='https:'&&!target.port
  const previous=data.jobs.filter(row=>row.company===item.company && !same(row,item) && row.stage!=='已结束')
  const missing=[!profile.name?'姓名':'',!profile.email?'邮箱':'',!profile.phone?'手机':''].filter(Boolean)
  function normal() {
    window.open(item.url,'_blank','noopener,noreferrer')
    put(current,{resume:profile.id,stage:current.stage==='已收藏'?'准备中':current.stage},'打开招聘链接，待本人确认')
    open(null)
  }
  return <Modal title="网申前检查"><div className="stack"><div className="line"><Logo item={item}/><div><h3>{item.title}</h3><small>{item.company} · {new URL(item.url).host}</small></div></div>
    <div className="spread">使用简历 <ResumePick value={profile.id} change={setProfile}/></div>
    <Referral job={item}/>
    <CampusAge item={item}/>
    {item.campus?.channel==='公告入口'&&<div className="hint">这里是公告入口，投递方式请在正文核对。请勿向陌生人付款。</div>}
    {!secure&&<div className="warning">此地址不支持专用浏览器，请核对域名。不要在非 HTTPS 页面填写个人资料。</div>}
    {missing.length>0&&<div className="hint">档案缺少{missing.join('、')}，可以在网站手动填写。</div>}
    {item.deadline&&item.deadline<day()&&<div className="warning">已过记录的申请截止日，请先确认能否补投。</div>}
    {!['准备中','已收藏'].includes(current.stage)&&<div className="warning">该岗位已经在「{current.stage}」，请勿重复提交。</div>}
    {previous.length>0&&<div className="warning">同公司已有 {previous.length} 个其他岗位，请核对志愿上限及优先级。</div>}
    {matched(item,profile).flags.map(flag=><div key={flag} className="warning">{flag}</div>)}
    <p>打开独立窗口，在官网登录并进入申请表，再回到投迹点击「扫描表单」。核对后填写，附件、声明和最终提交由你完成。</p>
    {secure&&<Button className="primary" disabled={busy} icon={ArrowUpRight} onClick={async()=>{setBusy(true);await apply({...item,resume:profile.id});setBusy(false)}}>{busy?'正在启动…':'用专用浏览器网申'}</Button>}
    <Button onClick={normal} disabled={busy} icon={ExternalLink}>普通浏览器打开 · 可配合扩展</Button>
    <p className="muted">打开链接只会进入「准备中」。提交成功后请手动更新进度。</p>
  </div></Modal>
}

export function JobEditor({item}:{item?:Job}) {
  const {open,put,saved,notify,show}=useApp()
  const [draft,setDraft]=useState<Partial<Job>>(item||{stage:'已收藏',source:'manual',id:uid()})
  const [dirty,setDirty]=useState(false)
  function patch(patch:Partial<Job>) {setDraft({...draft,...patch});setDirty(true)}
  const field=(key:keyof Job,label:string,required=false,multi=false,type='text',placeholder='')=><Field label={label} required={required} multiline={multi} wide={multi||key==='url'} value={String(draft[key]||'')} type={type} placeholder={placeholder} change={value=>patch({[key]:value})}/>
  function save(event:React.FormEvent) {
    event.preventDefault()
    const result=job.safeParse(draft)
    if(!result.success){notify('请检查公司、名称及完整的 HTTP / HTTPS 链接');return}
    const duplicate=saved(result.data)
    if(duplicate && duplicate.id!==item?.id){notify('该岗位已在看板，已打开原记录');show(duplicate);return}
    put(result.data,result.data,item?'编辑岗位':'手动添加岗位');open(null)
  }
  return <Modal title={item?'编辑岗位':'添加岗位'} wide onClose={()=>{if(!dirty||confirm('放弃未保存的修改？'))open(null)}}><form className="stack" onSubmit={save}>
    <div className="fields">{field('company','公司',true)}{field('title','岗位名称',true)}{field('url','申请链接',false,false,'url','https://…')}
      {field('city','工作地点')}{field('team','团队 / 部门')}{field('salary','薪资范围')}{field('deadline','申请截止',false,false,'date')}
      <label className="field">招聘类型<Select placeholder="未注明" value={draft.type||''} options={['实习','校招','社招','兼职']} change={type=>patch({type})}/></label>
      <label className="field">投递阶段<Select value={draft.stage!} options={stages} change={stage=>patch({stage})}/></label>
      {field('description','岗位职责 / 完整 JD',false,true,'text','可直接粘贴岗位描述，保存后提取关键词。')}{field('requirements','岗位要求',false,true)}{field('notes','跟进备注',false,true)}
    </div>
    <div className="spread"><small>{item?.campus?'按招聘公告编号去重':'自动按岗位链接去重'}</small><Button className="primary" type="submit">保存到看板</Button></div>
  </form></Modal>
}
