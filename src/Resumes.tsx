import { useState } from 'react'
import { ArrowDownToLine,ArrowUpFromLine,BookOpen,BriefcaseBusiness,FileText,FolderOpen,GraduationCap,Plus,Printer,Trash2,UserRound } from 'lucide-react'
import { entry,profile } from '../shared/model.mjs'
import { day,download,message,progress,uid,useApp,type Profile } from './data'
import { extract,parseResume } from './importer'
import { Button,CopyButton,Field,Modal,ResumePick,SectionTitle,Tool } from './ui'

const sections={education:'教育经历',work:'工作与实习',projects:'项目经历'}
type Section=keyof typeof sections
const sectionKeys=Object.keys(sections) as Section[]
const basics={name:'姓名',phone:'手机',email:'邮箱',city:'现居城市',target:'意向岗位',cities:'意向城市',firstName:'英文名',lastName:'英文姓',website:'个人主页 / 作品集',github:'GitHub',linkedin:'LinkedIn',years:'工作年限（年）',languages:'语言能力'}
type Basic=keyof typeof basics
const keys=Object.keys(basics) as Basic[]

export function Resumes() {
  const {data,resume,update,open,notify}=useApp()
  const [editing,setEditing]=useState('基本资料')
  const [preview,setPreview]=useState(false)
  const change=(patch:Partial<Profile>)=>update(state=>({...state,profiles:state.profiles.map(row=>row.id===resume.id?{...row,...patch}:row)}))
  const remove=()=>{
    if(data.jobs.some(item=>item.resume===resume.id)){notify('有岗位正在使用这份简历，请先切换关联版本');return}
    if(confirm(`确认删除「${resume.label}」？`))update(state=>{const profiles=state.profiles.filter(row=>row.id!==resume.id);return {...state,profiles,active:profiles[0].id}})
  }
  const tabs=[['基本资料',UserRound],['教育经历',GraduationCap],['工作与实习',BriefcaseBusiness],['项目经历',FolderOpen],['常用回答',BookOpen],['简历原文',FileText]] as const
  return <><SectionTitle title="简历档案" note="每个方向可以保留一份独立版本。所有编辑自动保存在本机。" actions={<><Button icon={ArrowUpFromLine} onClick={()=>open({kind:'import'})}>导入简历</Button><Button icon={Plus} className="primary" onClick={()=>open({kind:'addResume'})}>新建版本</Button></>}/>
    <div className="panel spread wrap resume-bar"><div className="line"><ResumePick value={resume.id} change={active=>update(state=>({...state,active}))}/><small>当前使用 · {progress(resume)}%</small></div>
      <div className="line wrap"><Button icon={Printer} onClick={()=>setPreview(true)}>打印 / PDF</Button><Button icon={ArrowDownToLine} onClick={()=>download(`ApplyTrail-${resume.label}.json`,JSON.stringify({format:'ApplyTrailResume',profile:resume},null,2))}>导出简历</Button><Tool title="删除版本" disabled={data.profiles.length<=1} onClick={remove}><Trash2/></Tool></div></div>
    <div className="resume-layout"><div className="panel resume-tabs">{tabs.map(([title,Icon])=><button key={title} className={editing===title?'active':''} onClick={()=>setEditing(title)}><Icon size={17}/>{title}</button>)}</div>
      <article className="panel padded stack" key={resume.id}><h2>{editing}</h2>
        {editing==='基本资料'&&<><label className="field"><span>版本名称</span><input key={resume.label} defaultValue={resume.label} maxLength={100} onBlur={event=>{if(event.target.value.trim())change({label:event.target.value.trim()});else event.target.value=resume.label}}/></label>
          <div className="fields">{keys.map(key=><Field key={key} label={basics[key]} value={resume[key]} change={value=>change({[key]:value})}/>)}</div>
          <Field label="技能与工具" multiline value={resume.skills} change={skills=>change({skills})} placeholder="例如：SQL、Excel、用户研究、Figma"/>
          <Field label="个人简介" multiline value={resume.intro} change={intro=>change({intro})}/></>}
        {sectionKeys.filter(key=>sections[key]===editing).map(key=><Experience key={key} type={key} change={change} resume={resume}/>)}
        {editing==='常用回答'&&<><p>完整问题一致时自动匹配。不会替你勾选声明或回答敏感问题。</p>
          {resume.answers.map((answer,index)=><div className="entry stack" key={index}><div className="spread"><b>回答 {index+1}</b><div className="line"><CopyButton value={answer.answer}/><Tool title="删除回答" onClick={()=>{if(confirm('删除这条回答？'))change({answers:resume.answers.filter((_,position)=>position!==index)})}}><Trash2/></Tool></div></div>
            {(['question','answer'] as const).map(key=><Field key={key} label={key==='question'?'问题原文':'回答'} multiline={key==='answer'} value={answer[key]} change={value=>change({answers:resume.answers.map((row,position)=>position===index?{...row,[key]:value}:row)})}/>)}</div>)}
          <Button icon={Plus} onClick={()=>change({answers:[...resume.answers,{question:'',answer:''}]})}>添加回答</Button></>}
        {editing==='简历原文'&&<><p>仅用作本地匹配证据，不会作为整段内容自动填入网申表。修改此处不会覆盖已确认的结构化档案。</p><Field label="文本" value={resume.original} max={100000} multiline rows={18} change={original=>change({original})}/></>}
      </article></div>
    {preview&&<Modal title="简历预览" wide onClose={()=>setPreview(false)}><article className="printable"><h1>{resume.name || resume.label}</h1><p>{[resume.target,resume.email,resume.phone,resume.city,resume.website].filter(Boolean).join(' · ')}</p><p>{resume.intro}</p>{sectionKeys.map(key=>resume[key].length>0&&<section key={key}><h2>{sections[key]}</h2>{resume[key].map((item,index)=><div key={index}><div className="spread"><h3>{[item.org,item.role,item.degree].filter(Boolean).join(' · ')}</h3><small>{[item.from,item.to].filter(Boolean).join(' — ')}</small></div><p className="preserve">{item.detail}</p></div>)}</section>)}{resume.skills&&<><h2>技能与工具</h2><p>{resume.skills}</p></>}<p>{resume.languages}</p></article><p className="muted">仅打印结构化档案。请先在各模块补全需要展示的经历。</p><Button className="primary" icon={Printer} onClick={()=>window.print()}>打印 / 另存为 PDF</Button></Modal>}
  </>
}

function Experience({type,change,resume}:{type:Section,change:(value:Partial<Profile>)=>void,resume:Profile}) {
  const rows=resume[type]
  const school=type==='education'
  const names={org:school?'学校':type==='projects'?'项目名称':'公司名称',role:school?'专业':type==='projects'?'项目角色':'职位',degree:'学历',from:'开始时间',to:'结束时间',detail:school?'课程 / 荣誉':'具体工作与成果'}
  return <><p>按网申表出现的顺序排列，第一个条目优先填入。</p>
    {rows.map((row,index)=><section key={index} className="entry stack"><div className="spread"><b>{sections[type]} {index+1}</b><div className="line">
      {index>0&&<button className="link" onClick={()=>change({[type]:[row,...rows.filter((_,position)=>position!==index)]})}>设为首项</button>}
      <Tool title="删除经历" onClick={()=>{if(confirm('删除此段经历？'))change({[type]:rows.filter((_,position)=>position!==index)})}}><Trash2/></Tool></div></div>
      <div className="fields">{(Object.keys(names) as (keyof typeof names)[]).map(key=>(school||key!=='degree')&&<Field key={key} label={names[key]} value={row[key]} multiline={key==='detail'} wide={key==='detail'} placeholder={['from','to'].includes(key)?'YYYY-MM':undefined} change={value=>change({[type]:rows.map((item,position)=>position===index?{...item,[key]:value}:item)})}/>)}</div></section>)}
    <Button icon={Plus} onClick={()=>change({[type]:[...rows,entry.parse({})]})}>添加{sections[type]}</Button></>
}
export function AddResume() {
  const {resume,update,open,notify}=useApp()
  const [label,setLabel]=useState('')
  const [clone,setClone]=useState(true)
  function save() {
    if(!label.trim())return
    const next=profile.parse({...(clone?resume:{}),label,id:uid()})
    update(state=>({...state,profiles:[...state.profiles,next],active:next.id}));open(null);notify('已切换到新版本')
  }
  return <Modal title="新建简历版本"><div className="stack"><Field label="版本名称" max={100} value={label} change={setLabel} placeholder="例如：商业分析 · 实习"/><label className="line"><input type="checkbox" checked={clone} onChange={event=>setClone(event.target.checked)}/>复制「{resume.label}」的内容</label><Button onClick={save} disabled={!label.trim()} className="primary">创建并使用</Button></div></Modal>
}
export function ImportDialog() {
  const {update,open,notify}=useApp()
  const [label,setLabel]=useState(`导入简历 ${day()}`)
  const [raw,setRaw]=useState('')
  const [busy,setBusy]=useState(false)
  const [draft,edit]=useState<Profile>()
  const [error,setError]=useState('')
  async function read(file?:File) {
    if(!file)return
    setBusy(true);setError('');setRaw('')
    try {setRaw(await extract(file));setLabel(file.name.replace(/\.[^.]+$/,'').slice(0,100))}catch(error){setError(message(error))}finally{setBusy(false)}
  }
  function parse() {
    try {edit(parseResume(raw,label));setError('')}catch(error){setError(message(error).slice(0,230))}
  }
  function save() {
    if(!draft)return
    update(current=>({...current,profiles:[...current.profiles,draft],active:draft.id}));open(null);notify('已保留旧版本，请继续核对经历与时间')
  }
  return <Modal title={draft?'核对识别结果':'导入简历'} wide><div className="stack">{!draft?<><p>本机解析 PDF、DOCX、TXT 或粘贴文本。也支持投迹简历 JSON、OpenJobAutofill 备份的基础信息和主要经历。</p>
    <label className="upload"><ArrowUpFromLine/>{busy?'读取中…':'选择本机文件'}<input disabled={busy} type="file" accept=".json,.pdf,.txt,.md,.docx" hidden onChange={event=>{void read(event.target.files?.[0]);event.target.value=''}}/></label>
    <Field label="版本名称" max={100} value={label} change={setLabel}/><Field label="简历文本或备份内容" multiline rows={8} max={1000000} value={raw} change={setRaw} placeholder="将简历粘贴到这里…"/>
    <Button className="primary" disabled={!raw.trim()||busy||!label.trim()} onClick={parse}>本地识别并预览</Button></>:<>
      <div className="hint">文本模式只提取候选字段并保留原文，经历请按段补充。备份模式会跳过证件等敏感字段。所有结果请自行确认。</div>
      <div className="fields">{keys.slice(0,5).map(key=><Field key={key} label={basics[key]} value={draft[key]} change={value=>edit({...draft,[key]:value})}/>)}</div><Field label="技能" value={draft.skills} multiline change={skills=>edit({...draft,skills})}/>
      {sectionKeys.map(key=><p key={key}>{sections[key]} · {draft[key].length} {draft[key].map(row=>row.org).join('、')}</p>)}
      <div className="spread"><Button onClick={()=>edit(undefined)}>返回</Button><Button className="primary" onClick={save}>另存为新版本</Button></div></>}
    {error&&<div className="warning">{error}</div>}</div></Modal>
}
