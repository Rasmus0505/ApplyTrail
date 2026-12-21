import { useEffect,useRef,useState,type ReactNode,type ButtonHTMLAttributes } from 'react'
import { Bookmark, Check, ChevronDown, Copy, Inbox, Plus, X, type LucideIcon } from 'lucide-react'
import { useApp, type Job, type Profile, matched } from './data'

export function Button({icon:Icon,children,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{icon?:LucideIcon}) {
  return <button type="button" className={`btn ${className}`} {...props}>{Icon&&<Icon size={16}/>} {children}</button>
}
export function Tool({title,children,...props}:ButtonHTMLAttributes<HTMLButtonElement> & {title:string}) {
  return <button type="button" aria-label={title} title={title} className="tool" {...props}>{children}</button>
}
export function CopyButton({value,label}:{value:string,label?:string}) {
  const {notify}=useApp()
  const [done,setDone]=useState(false)
  async function copy() {
    try {await navigator.clipboard.writeText(value);setDone(true);setTimeout(()=>setDone(false),1800);notify('已复制到剪贴板')}
    catch {notify('浏览器限制剪贴板访问，请手动复制')}
  }
  return label?<Button onClick={copy} icon={done?Check:Copy}>{label}</Button>:<Tool onClick={copy} title="复制">{done?<Check/>:<Copy/>}</Tool>
}
export function SectionTitle({title,note,actions}:{title:string,note?:string,actions?:ReactNode}) {
  return <div className="section-title"><div><h1>{title}</h1>{note&&<p>{note}</p>}</div><div className="line wrap">{actions}</div></div>
}
export function Empty({title,note,action,icon:Icon=Inbox}:{title:string,note?:string,action?:ReactNode,icon?:LucideIcon}) {
  return <div className="empty"><div><Icon size={29}/></div><h3>{title}</h3><p>{note}</p>{action}</div>
}
export function Select({value,options,placeholder,change,icon:Icon,title}:{value:string,options:string[],placeholder?:string,change:(value:string)=>void,icon?:LucideIcon,title?:string}) {
  return <label className={'select '+(value&&placeholder?'chosen':'')}>{Icon&&<Icon size={15}/>}<span>{value||placeholder}</span><ChevronDown size={14}/>
    <select aria-label={title || placeholder} value={value} onChange={event=>change(event.target.value)}>
      {placeholder&&<option value="">{placeholder}</option>}{options.map(option=><option key={option}>{option}</option>)}
    </select></label>
}
export function Modal({title,children,wide=false,onClose}:{title:string,children:ReactNode,wide?:boolean,onClose?:()=>void}) {
  const {open}=useApp()
  const ref=useRef<HTMLDialogElement>(null)
  const close=()=>onClose?onClose():open(null)
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[])
  return <dialog ref={ref} className={wide?'wide':''} onCancel={event=>{event.preventDefault();close()}} onMouseDown={event=>{if(event.target===ref.current){const rect=ref.current.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close()}}}>
    <div className="modal-top"><h2>{title}</h2><Tool title="关闭" onClick={close}><X/></Tool></div><div className="modal-body">{children}</div>
  </dialog>
}
export function Field({label,value,change,multiline=false,placeholder,type='text',required=false,wide=false,max,rows=4}:{label:string,value:string,change:(value:string)=>void,multiline?:boolean,placeholder?:string,type?:string,required?:boolean,wide?:boolean,max?:number,rows?:number}) {
  const props={value,placeholder,required,maxLength:max || (multiline?40000:512),onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>change(event.target.value)}
  return <label className={'field '+(wide?'span':'')}><span>{label}{required&&<i> *</i>}</span>{multiline?<textarea rows={rows} {...props}/>:<input type={type} {...props}/>}</label>
}
export function Logo({item,big=false}:{item:Job,big?:boolean}) {
  const name=item.company
  const marks:Record<string,ReactNode>={
    '美团':<b>美团</b>, '腾讯':<strong>T</strong>, '网易':<svg width="32" height="32" viewBox="0 0 32 32" fill="none"><path d="M20 4c-9 2-13 13-7 18 4 3 11 0 10-6-1-5-7-6-8-1-.5 3 3 4 4 2M11 9C0 16 7 31 20 27c11-4 10-18 2-19" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/></svg>,
    'Figma':<svg viewBox="0 0 20 30" height="67%"><rect x="0" width="20" height="10" rx="5" fill="#ff7761"/><path d="M10 0H5a5 5 0 0 0 0 10h5" fill="#f24e1e"/><path d="M10 10H5a5 5 0 0 0 0 10h5" fill="#a259ff"/><circle cx="15" cy="15" r="5" fill="#1abcfe"/><path d="M10 20H5a5 5 0 1 0 5 5" fill="#0acf83"/></svg>,
    Stripe:<strong>S</strong>,Linear:<span className="linear-mark"/>,OpenAI:'AI',Binance:'B'
  }
  return <div aria-hidden className={`company-icon ${big?'big':''}`} data-name={name}>{Object.hasOwn(marks,name)?marks[name]:name.slice(0,1)}</div>
}
export function SaveButton({item}:{item:Job}) {
  const {saved,put,remove}=useApp()
  const current=saved(item)
  return <Tool title={current?'取消收藏':'收藏岗位'} onClick={event=>{event.stopPropagation();if(current) remove(current);else put(item)}}>
    <Bookmark size={18} fill={current?'#2077aa':'none'} color={current?'#2077aa':undefined}/>
  </Tool>
}
export function ResumePick({value,change}:{value:string,change:(value:string)=>void}) {
  const {data}=useApp()
  return <select aria-label="简历版本" value={value} onChange={event=>change(event.target.value)}>{data.profiles.map(row=><option value={row.id} key={row.id}>{row.label}</option>)}</select>
}
export function CompareBar() {
  const {compare,clearCompare,open}=useApp()
  if (!compare.length) return null
  return <div className="compare-bar"><span>已选 {compare.length} / 3</span><Button disabled={compare.length<2} onClick={()=>open({kind:'compare'})}>对比岗位</Button><Tool title="清空对比" onClick={clearCompare}><X/></Tool></div>
}
export function Compare() {
  const {compare,resume,show,toggleCompare}=useApp()
  return <Modal title="岗位对比" wide><div className="compare-grid" style={{gridTemplateColumns:`repeat(${compare.length},minmax(220px,1fr))`}}>
    {compare.map(item=><Comparison key={item.id} item={item} resume={resume} view={()=>show(item)} remove={()=>toggleCompare(item)}/>)}</div></Modal>
}
function Comparison({item,resume,view,remove}:{item:Job,resume:Profile,view:()=>void,remove:()=>void}) {
  const info=matched(item,resume)
  return <article><div className="spread"><Logo item={item}/><Tool title="移出对比" onClick={remove}><X/></Tool></div><h3>{item.title}</h3><p>{item.company} · {item.city || '地点待定'}</p>
    {Object.entries({'招聘类型':item.type,'薪酬':item.salary,'截止时间':item.deadline,'关键词覆盖':info.ratio==null?'暂无对照':`${info.ratio}%`,'已覆盖':info.matches.map(hit=>hit.skill).join('、'),'需补充证据':info.missing.map(hit=>hit.skill).join('、'),'核对事项':info.flags.join('；')}).map(([key,value])=><div key={key}><small>{key}</small><p>{value||'—'}</p></div>)}
    <Button icon={Plus} onClick={view}>查看详情</Button></article>
}
