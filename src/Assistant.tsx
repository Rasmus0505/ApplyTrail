import { useEffect,useState } from 'react'
import { ArrowUpRight,Check,ClipboardCheck,Download,Eye,FilePenLine,HardDrive,PanelTopOpen,Plug,RotateCcw,ScanLine,ShieldCheck,Upload } from 'lucide-react'
import { job,workspace } from '../shared/model.mjs'
import { api,backup,message,uid,useApp,type AI,type FormRow,type Job,type Workspace } from './data'
import { Button,CopyButton,Empty,Field,Modal,ResumePick,SectionTitle } from './ui'

export function Assistant() {
  const {target,practice,data,resume,saved,apply,go,open,put,root}=useApp()
  const [address,setAddress]=useState('')
  const [selected,setSelected]=useState(target?.resume||resume.id)
  const [rows,setRows]=useState<FormRow[]>([])
  const [url,setUrl]=useState('')
  const [busy,setBusy]=useState(false)
  const [info,setInfo]=useState('')
  const [error,setError]=useState('')
  const [canUndo,setUndo]=useState(false)
  const [sent,setSent]=useState(false)
  const profile=data.profiles.find(row=>row.id===selected) || resume
  const values=window.applyTrail.choices(profile)
  const current=target&&(saved(target)||target)
  const count=rows.filter(row=>row.selected).length
  const blocked=rows.filter(row=>row.required && !row.occupied && !row.selected).length
  useEffect(()=>{setRows([]);setInfo('');setError('');setUrl('');setUndo(false);setSent(false);setSelected(target?.resume||resume.id)},[target,practice])
  async function action(name:string) {
    setError('');setBusy(true);setInfo('')
    try {
      if(name==='scan') {
        const result=await api<{rows:FormRow[],url:string}>('browser',{action:name})
        setRows(window.applyTrail.plan(result.rows,profile));setUrl(result.url);setSent(false)
        if(!result.rows.length)setInfo('没有发现可见表单，请进入填写步骤或切换标签页后重新扫描。跨域嵌入表单请手动处理。')
      } else if(name==='fill') {
        const records=rows.filter(row=>row.selected).map(({revision,label,value,index})=>({revision,label,value,index}))
        if(!confirm(`将 ${records.length} 项资料写入 ${new URL(url).hostname}。网站可能自动保存，确认继续？`))return
        const {results}=await api<{results:{index:number,ok:boolean,reason:string}[]}>('browser',{action:name,records,url})
        const done=results.filter(result=>result.ok).length
        setRows(rows.map(row=>{const result=results.find(item=>item.index===row.index);return result?{...row,reason:result.ok?'已核对':result.reason,selected:false,locked:true}:row}))
        setUndo(true);setSent(true)
        setInfo(`已回读核对 ${done} 项，${records.length-done} 项未通过核对。请检查网页、上传附件并自行提交。`)
        if(current && !practice)put(current,{resume:profile.id},`填写核对 ${done} 项 · ${profile.label} · 未确认提交`)
      } else if(name==='undo') {
        const result=await api<{count:number}>('browser',{action:name,url})
        setInfo(`已撤回 ${result.count} 项；手动修改过的值保持不变。撤销无法删除网站已经保存的副本。`)
        setUndo(false);setRows([]);setSent(false)
      } else if(name==='capture') {
        const result=await api<Partial<Job>>('browser',{action:name})
        const item=job.parse({...result,id:uid(),source:'browser',company:result.company||'待补充',title:result.title||'待补充'})
        open({kind:'job',job:item})
      } else await api('browser',{action:name})
    }catch(error){setError(message(error))}finally{setBusy(false)}
  }
  const patch=(index:number,values:Partial<FormRow>)=>setRows(current=>current.map(row=>row.index===index?{...row,...values}:row))
  async function direct() {
    setBusy(true);setError('')
    try {
      if(!address.startsWith('https://'))throw Error('请填写完整的 HTTPS 招聘链接')
      await api('browser',{action:'open',url:address});setUrl('');setRows([]);setUndo(false);setInfo('进入填写步骤后，点击「扫描表单」。')
    } catch(error){setError(message(error))}finally{setBusy(false)}
  }
  return <><SectionTitle title="网申助手" note="识别字段、预览答案、填后核对。最终提交始终由你完成。" actions={<><Button icon={Plug} onClick={()=>open({kind:'pair'})}>{root.connected?'已连接扩展':'连接扩展'}</Button><Button icon={PanelTopOpen} onClick={()=>apply(undefined,true)} disabled={busy}>练习填表</Button></>}/>
    <div className="split assistant-layout"><div className="stack">
      <section className="panel padded stack"><div className="spread wrap"><h2>{practice?'本地练习':current?current.company+' · '+current.title:'专用浏览器'}</h2><ResumePick value={profile.id} change={id=>{setSelected(id);setRows([]);setSent(false);setInfo('已切换简历，请重新扫描')}}/></div>
        {!current&&!practice?<div className="line wrap"><input className="grow" aria-label="招聘页面网址" type="url" value={address} onChange={event=>setAddress(event.target.value)} placeholder="粘贴招聘官网 https://…"/><Button disabled={busy||!address.trim()} icon={ArrowUpRight} onClick={direct}>打开链接</Button></div>:<p>{practice?'练习页不会向企业发送数据。':'在官网登录并进入申请表单，切勿在登录页填写。'}</p>}
        <div className="line wrap"><Button className="primary" disabled={busy} icon={ScanLine} onClick={()=>action('scan')}>{busy?'处理中…':'扫描表单'}</Button><Button disabled={busy} icon={Eye} onClick={()=>action('focus')}>查看网页</Button>
          {!practice&&<Button disabled={busy} icon={FilePenLine} onClick={()=>action('capture')}>收录当前岗位</Button>}
          {canUndo&&<Button disabled={busy} icon={RotateCcw} onClick={()=>action('undo')}>撤销填写</Button>}</div>
        {error&&<div className="warning">{error}</div>}{info&&<div className="hint" role="status">{info}</div>}
        {current&&!practice&&<div className="spread wrap"><p>看板阶段 · {current.stage}</p><Button disabled={!['已收藏','准备中'].includes(current.stage)} onClick={()=>{if(confirm('确认已在官网成功提交？这只更新本地记录。'))put(current,{stage:'已投递',resume:profile.id},'本人确认已在官网提交')}} icon={Check}>我已提交</Button></div>}
      </section>
      <section className="panel padded stack">{rows.length?<><div className="spread wrap"><h3>填写预览 · {rows.length} 项</h3><small>{new URL(url).hostname}</small></div>
        {!sent&&<div className="spread wrap"><span>已勾选 {count} 项 · {blocked} 个必填待核对</span><button className="link" onClick={()=>setRows(rows.map(row=>({...row,selected:count===0 && !row.locked&&!row.occupied&&!!row.value&&!row.reason})))}>{count?'取消全选':'勾选匹配项'}</button></div>}
        <div className="preview-rows">{rows.map(row=><div key={row.index} className={'preview-row '+(row.selected?'checked':'')}>
          <label className="line"><input type="checkbox" checked={row.selected} disabled={busy||sent||row.locked||row.occupied||!row.value} onChange={event=>patch(row.index,{selected:event.target.checked})}/><b>{row.label}{row.required&&!/[*＊]/.test(row.label)?' *':''}</b></label>
          {row.occupied||row.locked?<small>{row.reason}</small>:<><select aria-label={row.label+'取值来源'} value={values.find(item=>item.source===row.source)?.key||''} onChange={event=>{const choice=values.find(option=>option.key===event.target.value);patch(row.index,{value:choice?.value||'',source:choice?.source||'',selected:!!choice,reason:''})}}><option value="">{row.reason||'手动填写'}</option>{values.map(choice=><option key={choice.key} value={choice.key}>{choice.source}</option>)}</select>
            <input aria-label={row.label+'预览'} placeholder="本次填写内容" value={row.value} onChange={event=>patch(row.index,{value:event.target.value,source:'',reason:'',selected:!!event.target.value.trim()})}/></>}
        </div>)}</div>
        {!sent&&<Button disabled={busy||!count} className="primary" icon={ClipboardCheck} onClick={()=>action('fill')}>确认填写 {count} 项</Button>}
      </>:<Empty icon={ScanLine} title="等待扫描" note="打开专用浏览器中的申请表，点击上方按钮。未识别的字段可以手动选择资料。"/>}</section>
    </div>
    <div className="stack"><section className="panel padded stack"><div className="line"><ShieldCheck size={20}/><h3>你来做最后决定</h3></div><p>不会处理登录、验证码、证件、薪资、隐私授权或附件，不会覆盖已有内容。网站可能在你输入时自动保存。</p><p>若要在已登录的浏览器使用，选择「连接扩展」。专用浏览器关闭后不会保留登录状态。</p></section>
      <section className="panel padded stack"><div className="spread"><h3>资料速查</h3><button className="link" onClick={()=>go('resumes')}>编辑档案</button></div>
        {!values.length&&<p>档案为空，添加个人资料后开始填表。</p>}{values.map(choice=><div className="spread value-line" key={choice.key}><div><small>{choice.source}</small><p>{choice.value}</p></div><CopyButton value={choice.value}/></div>)}</section></div></div>
  </>
}
export function PairDialog() {
  const {root,setRoot,notify}=useApp()
  const [code,setCode]=useState('')
  async function pair() {
    try {setCode((await api<{code:string}>('pair')).code)} catch(error){notify(message(error))}
  }
  return <Modal title="连接浏览器扩展"><div className="stack">
    <p>1. 在 Edge 或 Chrome 的扩展管理页打开「开发人员模式」，选择「加载解压缩的扩展」。</p>
    <div className="hint spread"><span>{root.extension}</span><CopyButton value={root.extension}/></div>
    <p>2. 打开官网并点击投迹扩展，输入一次性配对码。配对后，扩展可以读取当前简历的填表字段，也可以将岗位写入看板。</p>
    {code&&<div className="spread"><h2>{code}</h2><CopyButton value={code}/></div>}
    <p>配对码有效期 3 分钟。本地服务或浏览器重启后需重新配对。扩展连接默认端口 18691。</p>
    <Button className="primary" onClick={pair}>{code?'重新生成':'生成配对码'}</Button>
    {root.connected&&<Button onClick={async()=>{try {await api('disconnect');setRoot({connected:false});setCode('');notify('已断开扩展')}catch(error){notify(message(error))}}}>撤销连接</Button>}
  </div></Modal>
}
export function Settings() {
  const {data,root,setRoot,open}=useApp()
  const [base,setBase]=useState(root.ai.base)
  const [model,setModel]=useState(root.ai.model)
  const [key,setKey]=useState('')
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  async function save(test=false,clear=false) {
    setBusy(true);setStatus('')
    try {
      if(!test) {
        const ai=await api<AI>('ai',{base,model:clear?'':model,key:clear?'':key})
        setRoot({ai});setKey('');setModel(ai.model);setStatus(ai.ready?'配置已保存至本次会话':'已关闭模型功能')
      } else {
        const result=await api<{text:string}>('generate',{kind:'test'})
        setStatus('连接成功：'+result.text.slice(0,80))
      }
    } catch(error){setStatus(message(error))}finally{setBusy(false)}
  }
  return <><SectionTitle title="偏好设置" note="不注册、无遥测。校招库独立存储，不随个人工作区备份迁移。"/>
    <div className="split"><section className="panel padded stack"><div className="spread"><h2>模型服务</h2><span className="tag">{root.ai.ready?root.ai.model:'本地规则模式'}</span></div>
      <p>可选。支持兼容 OpenAI Chat Completions 的接口。仅用于求职信、模拟面试与回答点评，不会自主操作网站。</p>
      <Field label="服务地址 · 不含 /chat/completions" value={base} change={setBase}/><Field label="模型名" value={model} change={setModel} placeholder="由你的服务商提供"/>
      <Field label="API Key · 仅保存在服务内存中" type="password" value={key} change={setKey} placeholder={root.ai.hasKey?'已有密钥；重新保存请再次输入':'本地模型可留空'}/>
      <div className="line wrap"><Button className="primary" disabled={busy||!model.trim()} onClick={()=>save()}>保存配置</Button><Button disabled={busy||!root.ai.ready} onClick={()=>save(true)}>测试已保存配置</Button><Button disabled={busy||!root.ai.ready} onClick={()=>save(false,true)}>关闭</Button></div>{status&&<div className="hint">{status}</div>}
      <p>发送前需要确认。会去掉姓名、电话和邮箱字段，但经历中仍可能包含个人信息，请先检查。</p>
    </section><div className="stack"><section className="panel padded stack"><div className="line"><HardDrive size={19}/><h3>工作区与备份</h3></div><p>{data.jobs.length} 条岗位 · {data.profiles.length} 份简历 · {data.events.length} 个日程</p><div className="hint spread"><span>{root.directory}</span><CopyButton value={root.directory}/></div><p>本机明文存储，保留上一版 .bak。备份包含个人资料，请妥善保管，不要随源码上传。</p>
      <div className="line wrap"><Button icon={Download} onClick={()=>backup(data)}>导出备份</Button><Button icon={Upload} onClick={()=>open({kind:'backup'})}>恢复备份</Button></div></section>
      <section className="panel padded stack"><h3>网申扩展</h3><p>{root.connected?'已配对，可在浏览器中使用。':'使用已登录的 Edge 或 Chrome 收录和填表。'}</p><Button icon={Plug} onClick={()=>open({kind:'pair'})}>管理连接</Button></section></div></div>
  </>
}
export function BackupDialog() {
  const {data,update,open,notify}=useApp()
  const [next,setNext]=useState<Workspace>()
  const [error,setError]=useState('')
  async function load(file?:File) {
    setNext(undefined);setError('')
    if(!file)return
    try {if(file.size>26000000)throw Error();setNext(workspace.parse(JSON.parse(await file.text())))}catch{setError('不是有效的投迹完整备份，当前数据未改动。')}
  }
  return <Modal title="恢复完整工作区"><div className="stack"><input type="file" accept=".json" onChange={event=>load(event.target.files?.[0])}/>
    {error&&<div className="warning">{error}</div>}
    {next&&<><p>{next.jobs.length} 条岗位 · {next.profiles.length} 份简历 · {next.events.length} 个日程</p>
      <div className="warning">恢复会替换当前数据，操作前自动下载一份当前备份。</div>
      <Button className="primary" onClick={()=>{if(confirm('确认替换整个工作区？')){backup(data);update(()=>next);open(null);notify('已加载备份')}}}>确认恢复</Button></>}
  </div></Modal>
}
export function Help() {
  const {go}=useApp()
  return <Modal title="第一次使用投迹"><div className="stack guide">{([
    ['resumes','01  准备资料','导入 PDF、DOCX 或旧简历备份。校对联系方式、学校、工作和项目，保存为不同方向的版本。'],
    ['discover','02  找岗位','输入「上海的产品实习，不要游戏」，也可筛选来源、订阅、比较三份岗位。在详情里查看匹配证据、求职信和模拟面试。'],
    ['campus','校招库 · 查公告和内推码','点「更新与导入」同步或导入表格，再按届别、批次、地点筛选。点击顶部数字切换企业、内推与导航。'],
    ['shortlist','03  智能选岗','指定目标与数量，自动去重、核对经历、标注风险，逐项选入清单。'],
    ['assistant','04  练习填表','试试「练习填表」，在专用浏览器的练习页扫描、确认、撤销。也能用浏览器扩展在自己的标签页中完成。'],
    ['board','05  管理进度','添加岗位、导入 CSV 或收藏。打开申请页只标为准备中，确认官网提交成功后再改为已投递。'],
    ['calendar','06  安排跟进','设置跟进时间，导出日历提醒。使用设置中的完整备份迁移全部记录。']
  ] as const).map(([page,title,note])=><button key={page} onClick={()=>go(page)}><h3>{title}</h3><p>{note}</p></button>)}</div></Modal>
}
