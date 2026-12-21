import { useState } from 'react'
import Papa from 'papaparse'
import { ArrowDownToLine,ArrowUpFromLine,CalendarPlus,Check,ChevronLeft,ChevronRight,Circle,Kanban,Layers3,List,Plus,Search,Trash2 } from 'lucide-react'
import { event,job,stages } from '../shared/model.mjs'
import { day,download,isLate,message,shift,stamp,uid,useApp,type Editor,type Job,type Task } from './data'
import { Button,Empty,Field,Logo,Modal,SectionTitle,Select,Tool } from './ui'

const phase:Record<string,string>={pending:'已收藏',applied:'已投递',interview:'面试',offer:'Offer',rejected:'已结束',skipped:'已结束',待投递:'已收藏',已拒绝:'已结束'}
function readCSV(content:string) {
  const parsed=Papa.parse<Record<string,string>>(content,{header:true,skipEmptyLines:'greedy',transformHeader:key=>key.trim()})
  if(parsed.errors.length) throw Error(`第 ${(parsed.errors[0].row||0)+2} 行格式有误，请检查后重试`)
  if(!parsed.data.length)throw Error('没有找到岗位数据')
  return parsed.data.map((row,index)=>{
    const status=row['阶段']||row.current_stage||row.status||''
    const result=job.safeParse({id:uid(),source:'csv',company:row['公司']||row.company,title:row['岗位']||row.job_title||row.title,
      city:row['城市']||row.location||row.city,url:row['链接']||row.job_url||row.url,team:row['团队']||row.role_family,
      description:row['岗位职责']||row.description,requirements:row['任职要求']||row.requirement,type:row['类型']||row.level,
      notes:row['备注']||row.notes,stage:stages.includes(status)?status:phase[status.toLowerCase()]||'已收藏',salary:row['薪资'],deadline:row['截止日期'],updated:row['更新日期']||row.posted_date})
    if(!result.success)throw Error(`第 ${index+2} 行数据不正确，请检查 ${result.error.issues[0].path.join('.')}`)
    return result.data
  })
}
function exportCSV(items:Job[]) {
  const rows=items.map(item=>({'公司':item.company,'岗位':item.title,'团队':item.team,'城市':item.city,'类型':item.type,'阶段':item.stage,'链接':item.url,'薪资':item.salary,'截止日期':item.deadline,'更新日期':item.updated,'岗位职责':item.description,'任职要求':item.requirements,'备注':item.notes}))
  download(`投迹-岗位-${day()}.csv`,'\ufeff'+Papa.unparse(rows,{escapeFormulae:true}),'text/csv')
}
export function Board() {
  const {data,open,go,importJobs,notify,show,put}=useApp()
  const [view,switchView]=useState('board')
  const [filter,setFilter]=useState('')
  const [query,search]=useState('')
  const jobs=data.jobs.filter(row=>(!filter||filter===row.stage) && `${row.company} ${row.title} ${row.team} ${row.city} ${row.notes}`.toLowerCase().includes(query.toLowerCase()))
  async function load(file?:File) {
    if(!file)return
    try {
      if(file.size>15000000)throw Error('文件过大，请拆分到 15 MB 以下')
      const items=readCSV(await file.text())
      if(confirm(`识别 ${items.length} 条，首条为「${items[0].company} · ${items[0].title}」。导入到看板并跳过重复项？`))importJobs(items)
    }catch(error){notify(message(error))}
  }
  const stats=[['全部岗位',data.jobs.length],['待申请',data.jobs.filter(item=>stages.indexOf(item.stage)<2).length],['流程中',data.jobs.filter(item=>['已投递','笔试','面试'].includes(item.stage)).length],['已获 Offer',data.jobs.filter(item=>item.stage==='Offer').length]]
  return <><SectionTitle title="投递看板" note="拖动卡片调整阶段，或打开岗位查看跟进记录。" actions={<><label className="btn"><ArrowUpFromLine size={16}/>导入 CSV<input hidden type="file" accept=".csv" onChange={event=>{void load(event.target.files?.[0]);event.target.value=''}}/></label><Button icon={ArrowDownToLine} disabled={!jobs.length} onClick={()=>exportCSV(jobs)}>导出 CSV</Button></>}/>
    <div className="stats panel">{stats.map(([label,value])=><div key={label}><p>{label}</p><strong>{value}</strong></div>)}</div>
    <div className="spread wrap tracker-tools"><div className="line wrap"><div className="text-search"><Search size={16}/><input value={query} onChange={event=>search(event.target.value)} placeholder="搜索公司、岗位、备注"/></div><Select placeholder="全部阶段" value={filter} options={stages} change={setFilter}/></div>
      <div className="segmented"><Tool title="看板视图" aria-pressed={view==='board'} onClick={()=>switchView('board')}><Kanban/></Tool><Tool title="列表视图" aria-pressed={view==='list'} onClick={()=>switchView('list')}><List/></Tool></div></div>
    {!jobs.length?<div className="panel"><Empty icon={Layers3} title={data.jobs.length?'没有符合筛选条件的岗位':'从第一条收藏开始'} note={data.jobs.length?'试试其他关键词。':'可以收藏官网搜索结果，或导入 CareerSail 岗位 CSV。'} action={<Button className="primary" onClick={()=>go('discover')}>发现岗位</Button>}/></div>:
      view==='board'?<div className="kanban">{stages.filter(stage=>!filter||filter===stage).map(stage=>{
        const items=jobs.filter(item=>item.stage===stage)
        return <section key={stage} onDragOver={event=>{event.preventDefault();event.currentTarget.classList.add('drop')}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))event.currentTarget.classList.remove('drop')}} onDrop={event=>{
          event.preventDefault();event.currentTarget.classList.remove('drop');const item=jobs.find(job=>job.id===event.dataTransfer.getData('application/applytrail'))
          if(item && item.stage!==stage)put(item,{stage})
        }}><h3><i data-stage={stage}/>{stage}<small>{items.length}</small></h3>
          {items.map(item=><article key={item.id} draggable onDragStart={event=>event.dataTransfer.setData('application/applytrail',item.id)}>
            <button onClick={()=>show(item)}><div className="line"><Logo item={item}/>{item.company}</div><h3>{item.title}</h3><p>{item.city||'未指定城市'}{item.type?' · '+item.type:''}</p></button>
            {item.deadline&&<small className={isLate(item)?'danger':''}>{item.deadline} 截止</small>}
            <div className="spread"><Select title={`${item.title} 投递阶段`} value={item.stage} options={stages} change={stage=>put(item,{stage})}/><Tool title="添加跟进" onClick={()=>open({kind:'event',jobId:item.id})}><CalendarPlus/></Tool></div>
          </article>)}</section>
      })}</div>:<div className="panel">{jobs.map(item=><div className="board-line" key={item.id}><button onClick={()=>show(item)} className="line"><Logo item={item}/><div><h3>{item.title}</h3><p>{item.company} · {item.city}</p></div></button><small>{stamp(item.history[0]?.at || item.saved)}</small><Select value={item.stage} options={stages} change={stage=>put(item,{stage})}/><Tool title="添加跟进" onClick={()=>open({kind:'event',jobId:item.id})}><CalendarPlus/></Tool></div>)}</div>}
  </>
}

const timeValue=(time:string)=>new Date(time).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
const esc=(text:string)=>text.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,value=>'\\'+value)
function exportCalendar(tasks:Task[]) {
  const lines=tasks.flatMap(task=>['BEGIN:VEVENT',`UID:${esc(task.id)}@applytrail.local`,`DTSTAMP:${timeValue(new Date().toISOString())}`,`DTSTART:${timeValue(task.time)}`,`DTEND:${timeValue(new Date(+new Date(task.time)+3600000).toISOString())}`,`SUMMARY:${esc(task.title)}`,`DESCRIPTION:${esc(task.notes)}`,'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:ApplyTrail','END:VALARM','END:VEVENT'])
  download('ApplyTrail.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ApplyTrail//FollowUp//ZH',...lines,'END:VCALENDAR',''].join('\r\n'),'text/calendar')
}
export function Calendar() {
  const {data,open,update,show}=useApp()
  const [selected,setDay]=useState(day())
  const month=selected.slice(0,7)
  const first=month+'-01'
  const start=shift(first,-((new Date(first+'T12:00').getDay()+6)%7))
  const deadlines=data.jobs.filter(item=>item.deadline && ['已收藏','准备中'].includes(item.stage))
  const tasks=[...data.events].sort((left,right)=>left.time.localeCompare(right.time))
  const upcoming=tasks.filter(item=>!item.done)
  const changeMonth=(amount:number)=>{const date=new Date(first+'T12:00');date.setMonth(date.getMonth()+amount);setDay(day(date.toISOString()))}
  const list=tasks.filter(item=>item.time.startsWith(selected))
  const row=(item:Task)=><div className={'task '+(item.done?'done':'')} key={item.id}><Tool title={item.done?'恢复待办':'完成待办'} onClick={()=>update(current=>({...current,events:current.events.map(task=>task.id===item.id?{...task,done:!task.done}:task)}))}>{item.done?<Check/>:<Circle/>}</Tool><button onClick={()=>open({kind:'event',task:item})}><b>{item.title}</b><small className={!item.done&&+new Date(item.time)<Date.now()?'danger':''}>{stamp(item.time)} · {data.jobs.find(job=>job.id===item.jobId)?.company||'个人日程'}</small></button></div>
  return <><SectionTitle title="跟进日历" note="统筹网申截止、笔试与面试。导出到系统日历可提前 30 分钟提醒。" actions={<><Button disabled={!upcoming.length} onClick={()=>exportCalendar(upcoming)} icon={ArrowDownToLine}>导出待办</Button><Button className="primary" icon={Plus} onClick={()=>open({kind:'event',day:selected})}>添加日程</Button></>}/>
    <div className="split calendar"><div className="panel padded"><div className="spread"><h2>{month.replace('-',' 年 ')} 月</h2><div className="line"><Tool title="上个月" onClick={()=>changeMonth(-1)}><ChevronLeft/></Tool><Button onClick={()=>setDay(day())}>今天</Button><Tool title="下个月" onClick={()=>changeMonth(1)}><ChevronRight/></Tool></div></div>
      <div className="month">{'一二三四五六日'.split('').map(label=><b key={label}>{label}</b>)}{Array.from({length:42},(_,index)=>{
        const value=shift(start,index),items=tasks.filter(item=>item.time.startsWith(value) && !item.done),jobs=deadlines.filter(item=>item.deadline===value)
        return <button key={value} className={`${selected===value?'selected':''} ${value===day()?'today':''} ${value.startsWith(month)?'':'dim'}`} onClick={()=>setDay(value)}><span>{Number(value.slice(-2))}</span>{items.length>0&&<small>{items.length} 待办</small>}{jobs.length>0&&<small>{jobs.length} 截止</small>}</button>
      })}</div></div>
      <div className="stack"><article className="panel padded"><div className="spread"><h3>{selected} 日程</h3><Tool title="添加日程" onClick={()=>open({kind:'event',day:selected})}><Plus/></Tool></div>{list.map(row)}{deadlines.filter(item=>item.deadline===selected).map(item=><button className="result-line" key={item.id} onClick={()=>show(item)}>{item.company} · {item.title} 截止</button>)}{!list.length&&!deadlines.some(item=>item.deadline===selected)&&<p>当天暂无安排</p>}</article>
      <article className="panel padded"><h3>全部待办 · {upcoming.length}</h3>{upcoming.map(row)}{!upcoming.length&&<p>没有待办事项</p>}</article>
      {deadlines.length>0&&<article className="panel padded"><h3>申请截止</h3>{deadlines.sort((left,right)=>left.deadline.localeCompare(right.deadline)).map(item=><button className="result-line" key={item.id} onClick={()=>show(item)}><small>{item.deadline}</small>{item.company} · {item.title}</button>)}</article>}</div></div></>
}
export function EventEditor({editor}:{editor:Extract<Editor,{kind:'event'}>}) {
  const {data,update,open,notify}=useApp()
  const item=data.jobs.find(job=>job.id===editor.jobId)
  const [task,edit]=useState<Task>(editor.task || {id:uid(),title:item?`${item.company} · 跟进${item.title}`:'',time:`${editor.day||day()}T10:00`,jobId:editor.jobId||'',notes:'',done:false})
  const conflict=data.events.find(row=>row.id!==task.id && !row.done && Math.abs(+new Date(row.time)-+new Date(task.time))<3600000)
  const save=(remove=false)=>{
    if(!remove&&!event.safeParse(task).success){notify('请填写日程和时间');return}
    update(current=>({...current,events:[...(remove?[]:[task]),...current.events.filter(row=>row.id!==task.id)]}));open(null);notify(remove?'日程已删除':'日程已保存')
  }
  return <Modal title={editor.task?'编辑日程':'添加日程'}><div className="stack"><Field label="日程" required value={task.title} change={title=>edit({...task,title})} placeholder="例如：产品经理一面"/>
    <label className="field">关联岗位<select value={task.jobId} onChange={event=>edit({...task,jobId:event.target.value})}><option value="">不关联</option>{data.jobs.map(item=><option value={item.id} key={item.id}>{item.company} · {item.title}</option>)}</select></label>
    <Field label="时间 · 本地时区" type="datetime-local" value={task.time} change={time=>edit({...task,time})}/>{conflict&&<div className="warning">与「{conflict.title}」相隔不到一小时，请确认时间。</div>}
    <Field label="地点、会议链接与备注" value={task.notes} multiline change={notes=>edit({...task,notes})}/><div className="spread">{editor.task?<Tool title="删除日程" onClick={()=>{if(confirm('删除这条日程？'))save(true)}}><Trash2/></Tool>:<span/>}<Button className="primary" onClick={()=>save()}>保存日程</Button></div></div></Modal>
}
