import { createContext, useContext } from 'react'
import type { z } from 'zod'
import { job,workspace,profile,event,subscription,search,identity,localDay } from '../shared/model.mjs'
import { assess } from '../shared/agent.mjs'

export type Job=z.infer<typeof job>
export type Workspace=z.infer<typeof workspace>
export type Profile=z.infer<typeof profile>
export type Task=z.infer<typeof event>
export type Watch=z.infer<typeof subscription>
export type Search=z.infer<typeof search>
export type Page='discover'|'campus'|'shortlist'|'board'|'calendar'|'resumes'|'assistant'|'watches'|'settings'
export type AI={ready:boolean,model:string,base:string,hasKey:boolean}
export type Root={revision:number,data:Workspace,directory:string,extension:string,connected:boolean,ai:AI}
export type Feed={items:Job[],status:{source:string,error?:string,count:number,more:boolean,scanned:number}[],plan:Search & {keyword:string,locations:string[],excluded:string[]},at:string}
export type FormRow={index:number,revision:string,label:string,value:string,source:string,required:boolean,occupied:boolean,locked:boolean,reason:string,selected:boolean,options:string[]}
export type Editor={kind:'job',job?:Job}|{kind:'event',task?:Task,jobId?:string,day?:string}|{kind:'import'}|{kind:'addResume'}|{kind:'apply',job:Job}|{kind:'pair'}|{kind:'compare'}|{kind:'detail',job:Job}|{kind:'backup'}|{kind:'help'}
export type Change=(data:Workspace)=>Workspace
export type State={
  root:Root,data:Workspace,resume:Profile,page:Page,modal:Editor|null,open:(modal:Editor|null)=>void,go:(page:Page)=>void,notify:(text:string)=>void,
  update:(change:Change)=>void,put:(item:Job,patch?:Partial<Job>,action?:string)=>void,remove:(item:Job)=>void,
  saved:(item:Job)=>Job|undefined,compare:Job[],toggleCompare:(item:Job)=>void,clearCompare:()=>void,
  apply:(item?:Job,practice?:boolean)=>Promise<void>,target:Job|undefined,practice:boolean,
  setRoot:(patch:Partial<Root>)=>void,run:(params:Search,refresh?:boolean,append?:boolean)=>Promise<Feed|undefined>,params:Search,feed:Feed|undefined,busy:boolean,
  importJobs:(items:Job[])=>void,show:(item:Job)=>void
}
export const Context=createContext<State>(null!)
export const useApp=()=>useContext(Context)
declare global {
  interface Window {
    applyTrail:{plan:(rows:FormRow[],profile:Profile)=>FormRow[],choices:(profile:Profile)=>{key:string,source:string,value:string}[]}
  }
}
let session=''
export async function api<Result>(path:string,body:unknown={}):Promise<Result> {
  if(!session) {
    const response=await fetch('/api/session',{headers:{'x-trail':'workspace'}})
    if(!response.ok) throw Error('本地服务未连接，请重新启动')
    session=(await response.json()).session
  }
  const response=await fetch(`/api/${path}`,{method:'POST',headers:{'content-type':'application/json','x-trail':session},body:JSON.stringify(body)})
  const result=await response.json()
  if(!response.ok) {
    if(response.status===403) session=''
    throw Error(result.error || '请求失败')
  }
  return result
}
export const uid=()=>crypto.randomUUID()
export const now=()=>new Date().toISOString()
export const day=(value?:string)=>value?localDay(new Date(value)):localDay()
export function shift(date:string,amount:number) {
  const time=new Date(`${date}T12:00`)
  time.setDate(time.getDate()+amount)
  return localDay(time)
}
export const stamp=(value:string)=>value?new Date(value).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
export const human=(value:string)=>value===day()?'今天':value===shift(day(),-1)?'昨天':value?.slice(5).replace('-','/') || ''
export const same=(left:Job,right:Job)=>left.id===right.id || identity(left)===identity(right)
export const blankSearch=()=>search.parse({})
export function changed(item:Job,patch:Partial<Job>,action:string) {
  return job.parse({...item,...patch,saved:item.saved || now(),history:[{at:now(),action},...item.history].slice(0,250)})
}
export function download(name:string,content:string,mime='application/json') {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
export function backup(data:Workspace) {download(`ApplyTrail-${day()}.json`,JSON.stringify(data,null,2))}
export function matched(item:Job,resume:Profile) {
  return assess(item,resume) as {needs:string[],matches:{skill:string,origin:string,quote:string,context:string}[],missing:{skill:string,context:string}[],flags:string[],ratio:number|null}
}
export const message=(error:unknown)=>error instanceof Error?error.message:'操作未完成，请重试'
export const isLate=(item:Job)=>item.deadline && item.deadline<day() && ['已收藏','准备中'].includes(item.stage)
export function progress(resume:Profile) {
  return Math.round(100*[resume.name,resume.email,resume.phone,resume.target,resume.skills,resume.education.some(row=>row.org),resume.work.some(row=>row.org)||resume.projects.some(row=>row.org),resume.intro].filter(Boolean).length/8)
}
