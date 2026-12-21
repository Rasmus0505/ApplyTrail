import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { initial, workspace } from '../shared/model.mjs'

export const directory=process.env.TRAIL_HOME || join(process.env.LOCALAPPDATA || homedir(),'ApplyTrail')
const file=join(directory,'workspace.json')
mkdirSync(directory,{recursive:true,mode:0o700})
let current=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{revision:0,data:initial()}
current.data=workspace.parse(current.data)
export const read=()=>current
export function update({data,revision}) {
  if(current.revision!==revision) throw Object.assign(Error('数据已在其他窗口更新，先导出草稿再刷新页面'),{status:409})
  const next={revision:revision+1,data:workspace.parse(data)}
  const json=JSON.stringify(next)
  if(Buffer.byteLength(json)>23000000) throw Error('工作区超过 23 MB，请备份并精简岗位')
  writeFileSync(`${file}.tmp`,json,{mode:0o600,flush:true})
  if(existsSync(file)) copyFileSync(file,`${file}.bak`)
  renameSync(`${file}.tmp`,file)
  current=next
  return {revision:next.revision}
}
