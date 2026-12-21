import { useState } from 'react'
import { ArrowRight,Check,ChevronRight,LoaderCircle,Sparkles } from 'lucide-react'
import { sources } from '../shared/model.mjs'
import { api,blankSearch,changed,message,useApp,type Job } from './data'
import { Button,Empty,Field,Logo,ResumePick,SectionTitle,Select } from './ui'

type Result={item:Job,reasons:string[],flags:string[],missing:string[],proof:{skill:string,origin:string,quote:string}[],draft:string,interview:string}
type Report={results:Result[],sourceStatus:{source:keyof typeof sources,error?:string}[],found:number,skipped:number,enriched:number,attempted:number}
export function Shortlist() {
  const {resume,data,params,update,go,show,saved,notify}=useApp()
  const [resumeId,setResume]=useState(resume.id)
  const [query,edit]=useState(params.query || resume.target)
  const [type,setType]=useState(params.type)
  const [city,setCity]=useState(params.city)
  const [limit,setLimit]=useState('5')
  const [distinct,setDistinct]=useState(false)
  const [campus,setCampus]=useState(false)
  const [result,setResult]=useState<Report>()
  const [selection,select]=useState<string[]>([])
  const [running,setRunning]=useState(false)
  const [error,setError]=useState('')
  const profile=data.profiles.find(row=>row.id===resumeId) || resume
  const [sourceList,setSources]=useState(params.sources)
  const [exclude,setExclude]=useState(params.exclude)
  const chosen=result?.results.filter(row=>selection.includes(row.item.id)&&!saved(row.item)) || []
  const reset=()=>{setResult(undefined);select([]);setError('')}
  async function run() {
    reset();setRunning(true)
    try {
      const report=await api<Report>('shortlist',{params:{...blankSearch(),query,type,city,exclude,sources:campus?blankSearch().sources:sourceList},resume:profile,limit:Number(limit),distinct,campus})
      setResult(report);select(report.results.filter(row=>!row.flags.length).map(row=>row.item.id))
    } catch(error){setError(message(error))}finally{setRunning(false)}
  }
  function save() {
    const queue=chosen.map(row=>changed(row.item,{resume:profile.id,stage:'准备中',draft:row.draft,interview:row.interview},'智能选岗 · 本人选入待申请清单'))
    update(state=>({...state,jobs:[...queue,...state.jobs]}))
    select([]);notify(`已为 ${queue.length} 个岗位保存求职信与面试题，尚未提交`)
  }
  return <><SectionTitle title="智能选岗" note="让投迹查找岗位、排除重复、核对简历证据，并为候选岗位准备申请材料。"/>
    <div className="shortlist-layout"><fieldset className="panel padded stack" disabled={running} onChangeCapture={reset}>
      <div className="spread"><h3>选岗任务</h3><ResumePick value={profile.id} change={setResume}/></div>
      <div className="task-mode">{['实时官网','校招库'].map((label,index)=><button key={label} type="button" aria-pressed={campus===!!index} onClick={()=>{setCampus(!!index);reset()}}>{label}</button>)}</div>
      <Field label="目标岗位或一句话要求" value={query} change={edit} max={180} placeholder="上海的产品实习，不要游戏"/>
      <div className="fields"><Field label="限定城市" value={city} change={setCity} placeholder="可留空"/><Field label="排除关键词" value={exclude} change={setExclude} placeholder="逗号分隔"/></div>
      <div className="spread wrap"><Select placeholder="全部类型" value={type} change={setType} options={['实习','校招','社招']}/><label className="line">最多 <Select title="清单上限" value={limit} change={setLimit} options={['3','5','8','12']}/> 个</label></div>
      {!campus&&<details><summary>招聘来源 · {sourceList.length} 个</summary><div className="line wrap source-list">{Object.entries(sources).map(([key,label])=><label className="line" key={key}><input type="checkbox" checked={sourceList.includes(key)} onChange={event=>setSources(event.target.checked?[...sourceList,key]:sourceList.filter(value=>value!==key))}/>{label}</label>)}</div></details>}
      <label className="line"><input type="checkbox" checked={distinct} onChange={event=>setDistinct(event.target.checked)}/>每家公司最多选一个岗位</label>
      <Button disabled={running||(!campus&&!sourceList.length)} icon={running?LoaderCircle:Sparkles} className="primary" onClick={run}>{running?'正在检索并核对…':'生成候选清单'}</Button>
      <small>{campus?'在本机校招库检索，取最近匹配的 120 条未收藏公告排序。公告可能包含多个岗位，请核实后再选入。':'在每个来源的首页结果中筛选。只发送搜索词和招聘类型，不向招聘网站发送你的简历。'}</small>
    </fieldset>
    <div className="stack">{error&&<div className="warning">{error}</div>}
      {!result?<section className="panel padded stack"><div className="shortlist-art"/><h2>{running?'正在对照岗位和简历…':'先筛选，再决定投哪几份'}</h2>
        <p>优先考虑职位名称、意向城市与可核实的技能；学历、年限和同公司已有申请会触发提醒。已收藏和明确过期的岗位不会再次入选。</p>
        <p>每份候选附一封本地起草的求职信和一组面试题。由你决定保存哪些，不会自动申请。</p>
        {!profile.skills&&!profile.original&&<Button disabled={running} onClick={()=>go('resumes')}>先补充简历证据 <ArrowRight size={15}/></Button>}</section>:<>
        <section className="panel padded stack"><div className="spread wrap"><h2>候选清单 · {result.results.length}</h2><Button className="primary" disabled={!chosen.length} onClick={save}>加入准备中 · {chosen.length}</Button></div>
          <p>条件命中 {result.found} 个，跳过 {result.skipped} 个已收录或过期岗位，额外读取 {result.enriched} / {result.attempted} 份详情。风险项默认不勾选。</p>
          {result.sourceStatus.filter(row=>row.error).map(row=><div key={row.source} className="warning">{sources[row.source]}：{row.error}</div>)}
          <button className="link" onClick={()=>go('board')}>打开投递看板 <ChevronRight size={15}/></button>
        </section>
        {!result.results.length&&<div className="panel"><Empty title="未找到新的候选" note="请尝试放宽关键词或增加招聘源。" action={campus&&<Button onClick={()=>go('campus')}>查看校招库</Button>}/></div>}
        {result.results.map(row=><article className="panel padded stack" key={row.item.id}>
          <div className="spread"><button className="line" onClick={()=>show(row.item)}><Logo item={row.item}/><div><h3>{row.item.title}</h3><p>{row.item.company} · {row.item.city}</p></div></button>
            {saved(row.item)?<Check size={18}/>:<input aria-label={'选入'+row.item.title} type="checkbox" checked={selection.includes(row.item.id)} onChange={event=>select(event.target.checked?[...selection,row.item.id]:selection.filter(id=>id!==row.item.id))}/>}</div>
          <div className="hint">{row.reasons.join('；')}</div>
          {row.flags.length>0&&<div className="warning">{row.flags.join('；')}</div>}
          {row.missing.length>0&&<p>待补证据：{row.missing.join('、')}</p>}
          <div>{row.proof.map(hit=><p key={hit.skill}>{hit.origin} · {hit.quote}</p>)}<details><summary>预览求职信和面试题</summary><p className="preserve">{row.draft+'\n\n'+row.interview}</p></details></div>
        </article>)}
      </>}
    </div></div></>
}
