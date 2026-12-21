import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname,resolve,sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { ZodError } from 'zod'
import { read,update,directory } from './store.mjs'
import { findJobs,detail } from './jobs.mjs'
import { aiSettings,generate } from './ai.mjs'
import { browserAction,closeBrowser } from './browser.mjs'
import { identity,job } from '../shared/model.mjs'
import { shortlist } from './shortlist.mjs'
import { campusStats,queryCampus,campusInfo,refreshCampus,importCampus } from './campus.mjs'

const port=Number(process.env.TRAIL_PORT || 18691)
const host=`127.0.0.1:${port}`
const origin=`http://${host}`
const dist=fileURLToPath(new URL('../dist/',import.meta.url))
const extDir=fileURLToPath(new URL('../extension/',import.meta.url))
const session=randomBytes(24).toString('hex')
let pair=null,connection=null
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.bcmap':'application/octet-stream'}
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})}
async function json(req) {
  const chunks=[]
  let length=0
  for await (const chunk of req) {
    length+=chunk.length
    if(length>24000000) fail('请求过大',413)
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}
async function api(path,req) {
  const from=req.headers.origin
  const extension=/^chrome-extension:\/\/[a-p]{32}$/.test(from || '')
  const local=from===origin || (process.env.TRAIL_DEV==='1' && from==='http://127.0.0.1:18692')
  if(req.method==='GET' && path==='health') return {app:'ApplyTrail',version:'1.1.0'}
  if(req.method==='GET' && path==='session' && (!from || local) && req.headers['sec-fetch-site']!=='cross-site' && req.headers['x-trail']==='workspace') return {session}
  if(req.method!=='POST' || !req.headers['content-type']?.startsWith('application/json')) fail('请求方法错误',405)
  if(extension && path==='connect') {
    const body=await json(req)
    if(!pair || pair.expiry<Date.now() || ++pair.attempts>6 || pair.code!==body.code) fail('配对码错误或已过期',403)
    connection={origin:from,token:randomBytes(24).toString('hex')}
    pair=null
    return {token:connection.token}
  }
  const paired=extension && connection?.origin===from && req.headers['x-trail']===connection.token
  if(paired && path==='profile') {
    const {data}=read()
    const {original,...profile}=data.profiles.find(item=>item.id===data.active)
    return profile
  }
  if(paired && path==='clip') {
    const body=await json(req)
    const item=job.parse({id:crypto.randomUUID(),source:'extension',company:body.company,title:body.title,city:body.city,description:body.description,url:body.url,deadline:body.deadline,saved:new Date().toISOString()})
    const {data,revision}=read()
    if(data.jobs.some(other=>identity(other)===identity(item))) return {message:'该岗位已经收藏'}
    update({revision,data:{...data,jobs:[item,...data.jobs]}})
    return {message:'已加入投递看板'}
  }
  if(!local || req.headers['x-trail']!==session) fail('会话已过期，请刷新页面',403)
  const body=await json(req)
  switch(path) {
    case 'read': return {...read(),directory,extension:extDir,connected:!!connection,ai:aiSettings()}
    case 'save': return update(body)
    case 'revision': return {revision:read().revision,connected:!!connection}
    case 'search': return findJobs(body,body.refresh===true)
    case 'shortlist': return shortlist(body,read().data.jobs)
    case 'campus': return queryCampus(body)
    case 'campus-summary': return campusStats()
    case 'campus-info': return campusInfo(body)
    case 'campus-refresh': return refreshCampus()
    case 'campus-import': return importCampus(body)
    case 'detail': return detail(String(body.id))
    case 'pair': pair={code:randomBytes(4).toString('hex').toUpperCase(),attempts:0,expiry:Date.now()+180000};return {code:pair.code}
    case 'disconnect': connection=null;pair=null;return {ok:true}
    case 'browser': return browserAction(body,origin)
    case 'ai': return aiSettings(body)
    case 'generate': return generate(body)
    default: fail('未找到功能',404)
  }
}
const server=createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
  try {
    if(req.headers.host!==host) fail('仅限本机访问',403)
    const path=decodeURIComponent(new URL(req.url,origin).pathname)
    if(path.startsWith('/api/')) return send(200,await api(path.slice(5),req))
    if(req.method!=='GET' || path.includes('\\') || path.includes(':')) fail('路径错误',404)
    const file=path==='/engine.js'?resolve(extDir,'engine.js'):resolve(dist,path==='/'?'index.html':path.slice(1))
    if(!file.startsWith(resolve(dist)+sep) && path!=='/engine.js') fail('路径错误',404)
    const bytes=await readFile(file).catch(()=>fail('请先执行 npm run build',404))
    res.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream'})
    res.end(bytes)
  } catch(error) {
    const message=error instanceof ZodError ? `数据格式错误：${error.issues[0].path.join('.')} ${error.issues[0].message}`:
      error.code==='ENOSPC'?'磁盘空间不足，写入失败':error.code==='EACCES'?'本地目录无法写入':error.message.split('\n')[0].slice(0,180)
    send(error.status || 400,{error:message})
  }
})
server.on('error',error=>{console.error(error.code==='EADDRINUSE'?'启动失败：端口已被占用':error.message);process.exitCode=1})
server.listen(port,'127.0.0.1',()=>console.log(`投迹 ApplyTrail · ${origin}`))
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{await closeBrowser();server.close()})
