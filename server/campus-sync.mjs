import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { existsSync,mkdtempSync,readFileSync,readdirSync,unlinkSync,rmdirSync } from 'node:fs'
import { directory } from './store.mjs'
import { compile } from './campus-data.mjs'

const run=promisify(execFile)
const base='WNcRbTcsSaUi2usaKu8csm1qnU2'
const tables=[
  {name:'campus',id:'tbl9Z9a9ynA7Pagk',view:'vewFArTk4K',fields:'专业要求 企业类型 公司 公告链接 备注 学历要求 工作地点 开始时间 截止时间 批次 招聘届次 招聘岗位 是否笔试 更新时间 简历投递链接 行业类别'.split(' ')},
  {name:'supplement',id:'tblBjrLKRBs3wXMR',fields:'公司 公司行业 公告链接 内推码 备注 岗位 工作地点 截止日期 投递链接 招聘类型 是否免笔试 更新时间'.split(' ')},
  {name:'refs',id:'tbluC2JdoLcfJ5dD',fields:['企业名称','内推码','日期']},
  {name:'links',id:'tblrd0CxJVGxCiDD',fields:['公司','公司2','链接','链接2','字段 1','字段 3','字段 4','字段 5']}
]
function cli() {
  const windows=join(process.env.APPDATA||'','npm/node_modules/@larksuite/cli/bin/lark-cli.exe')
  return process.platform==='win32' && existsSync(windows)?windows:'lark-cli'
}
export async function collect(folder,online=false,report=()=>{}) {
  const groups=[],revisions={}
  for(const table of tables) {
    const rows=[],seen=new Set()
    let offset=0,scope=''
    while(true) {
      if(offset>=100000)throw Error('数据超过单表同步上限')
      const file=online||table.view?`${table.name}-${offset}`:table.id
      if(online) {
        report(`${table.name} · 已读取 ${offset} 行`)
        const args=['base','+record-list','--base-token',base,'--table-id',table.id,'--as','user','--format','ndjson','--output',`${file}.ndjson`,'--limit','2000','--offset',String(offset)]
        if(table.view)args.push('--view-id',table.view)
        for(const field of table.fields)args.push('--field-id',field)
        try {await run(cli(),args,{cwd:folder,windowsHide:true,timeout:90000,maxBuffer:2000000})}
        catch(error){throw Error(error.code==='ENOENT'?'未找到 lark-cli，请先安装并授权，或导入表格。':'读取失败，请检查网络、飞书 CLI 登录状态与表格权限。旧数据未更改。')}
      }
      const manifest=JSON.parse(readFileSync(join(folder,file+'.manifest.json'),'utf8'))
      const context=JSON.stringify(manifest.query_context)
      if(manifest.base_token!==base||manifest.table_id!==table.id||manifest.timezone!=='Asia/Shanghai'||
        manifest.query_context?.record_scope!==(table.view?'view_filtered_records':'all_records')||!table.fields.every(field=>Object.hasOwn(manifest.columns,field))||
        manifest.rev==null||typeof manifest.has_more!=='boolean'||offset&&(manifest.rev!==revisions[table.name]||scope!==context))throw Error('表格版本、字段或查询范围发生变化，请重新同步。')
      revisions[table.name]=manifest.rev
      scope=context
      const bytes=readFileSync(join(folder,file+'.ndjson'))
      const lines=bytes.toString('utf8').split(/\r?\n/).filter(Boolean)
      if(lines.length!==manifest.records_count||bytes.length!==manifest.record_file_size_bytes)throw Error('下载不完整，保留原校招库。')
      for(const line of lines) {
        const row=JSON.parse(line)
        if(!row.record_id||seen.has(row.record_id))throw Error('检测到重复记录，请重新同步。')
        seen.add(row.record_id)
        rows.push(row)
      }
      if(!manifest.has_more)break
      if(!online&&!table.view||manifest.next_offset!==rows.length||manifest.next_offset<=offset)throw Error('分页缺失，保留原校招库。')
      offset=manifest.next_offset
    }
    groups.push({name:table.name,rows})
  }
  const compiled=compile(groups)
  if(!compiled.notices.length||!compiled.refs.length||!compiled.links.length)throw Error('未生成完整校招库，保留旧数据。')
  return {...compiled,revisions,counts:Object.fromEntries(groups.map(group=>[group.name,group.rows.length]))}
}

export async function sync(report) {
  const folder=mkdtempSync(join(directory,'campus-sync-'))
  try {return await collect(folder,true,report)}finally {
    for(const name of readdirSync(folder))if(/^(campus|supplement|refs|links)-\d+\.(ndjson|manifest\.json)$/.test(name))unlinkSync(join(folder,name))
    if(!readdirSync(folder).length)rmdirSync(folder)
  }
}
