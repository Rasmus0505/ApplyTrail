import Papa from 'papaparse'

export type SheetRow=Record<string,string>
const company=/^(公司|企业名称|公司名称|单位名称|企业|company)$/
const supported=/^(?:公司|企业名称|公司名称|单位名称|企业|company|内推码|推荐码|邀请码|内推链接|推荐链接|日期|批次|招聘类型|招聘批次|类型|招聘届次|届次|毕业年份|面向届别|招聘对象|招聘岗位|岗位|岗位名称|职位名称|职位|job_title|title|工作地点|城市|地点|location|行业类别|公司行业|行业大类|行业|所属行业|企业类型|企业性质|公司性质|是否笔试|是否免笔试|笔试|更新时间|更新日期|发布日期|开始时间|截止时间|截止日期|投递截止时间|deadline|公告链接|招聘公告|原文链接|官方公告|网申状态|简历投递链接|投递链接|网申链接|申请链接|网申地址|岗位链接|url|job_url|学历要求|学历|备注|招聘说明|专业要求|岗位要求|requirements)$/
function extractRows(matrix:string[][]) {
  const header=matrix.slice(0,20).findIndex(row=>row.some(cell=>company.test(cell.trim())))
  if(header<0)return []
  const headers=matrix[header].map(cell=>cell.trim().replace(/[\r\n]/g,''))
  const result:SheetRow[]=[]
  for(const cells of matrix.slice(header+1)) {
    const row:SheetRow={}
    headers.forEach((key,index)=>{
      const value=cells[index]?.trim()
      if(!value||!supported.test(key))return
      if(/时间|日期/.test(key)&&/^\d{5}(?:\.\d+)?$/.test(value))row[key]=new Date((Number(value)-25569)*86400000).toISOString().slice(0,10)
      else row[key]=value
    })
    if(Object.keys(row).some(key=>company.test(key)&&!company.test(row[key])))result.push(row)
  }
  return result
}

async function excel(file:File) {
  const {unzipSync,strFromU8}=await import('fflate')
  let expanded=0
  const archive=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if(!/^xl\/(sharedStrings\.xml|worksheets\/(sheet\d+\.xml|_rels\/sheet\d+\.xml\.rels))$/.test(entry.name))return false
    expanded+=entry.originalSize
    if(expanded>46000000)throw Error('表格解压后过大，请单独导出需要的工作表为 CSV。')
    return true
  }})
  const xml=(name:string)=>{
    const document=new DOMParser().parseFromString(strFromU8(archive[name]),'application/xml')
    if(document.querySelector('parsererror'))throw Error('表格格式有误，请另存为 CSV。')
    return document
  }
  const shared=archive['xl/sharedStrings.xml']?[...xml('xl/sharedStrings.xml').querySelectorAll('si')].map(cell=>cell.textContent||''):[]
  const records:SheetRow[]=[]
  for(const path of Object.keys(archive).filter(name=>/\/sheet\d+\.xml$/.test(name))) {
    const sheet=xml(path)
    const rels=path.replace('worksheets/','worksheets/_rels/')+'.rels'
    const targets=new Map<string,string>(),urls=new Map<string,string>()
    if(archive[rels])for(const rel of xml(rels).querySelectorAll('Relationship')) {
      const target=rel.getAttribute('Target')||''
      if(/^https?:\/\//i.test(target))targets.set(rel.getAttribute('Id')||'',target)
    }
    for(const link of sheet.querySelectorAll('hyperlink')) {
      const target=targets.get(link.getAttribute('r:id')||'')
      if(target)urls.set(link.getAttribute('ref')||'',target)
    }
    const matrix=[...sheet.querySelectorAll('sheetData row')].map(row=>{
      const cells:string[]=[]
      for(const cell of row.querySelectorAll('c')) {
        const ref=cell.getAttribute('r')||''
        const index=[...ref.replace(/\d/g,'')].reduce((total,char)=>total*26+char.charCodeAt(0)-64,0)-1
        if(index<0||index>150)continue
        const value=cell.querySelector('v')?.textContent||''
        const type=cell.getAttribute('t')
        const display=type==='s'?shared[Number(value)]:type==='inlineStr'?cell.querySelector('is')?.textContent:value
        const url=urls.get(ref)
        cells[index]=url?`[${display||''}](${url})`:display||''
      }
      return cells
    })
    records.push(...extractRows(matrix))
  }
  return records
}
export async function campusFile(file:File) {
  if(file.size>15000000)throw Error('文件超过 15 MB，请分批导入。')
  if(/\.xlsx$/i.test(file.name))return excel(file)
  const value=await file.text()
  const parsed=Papa.parse<string[]>(value,{skipEmptyLines:'greedy',delimiter:/\.tsv$/i.test(file.name)||value.split('\n').slice(0,8).some(line=>line.includes('\t'))?'\t':','})
  if(parsed.errors.length)throw Error('表格解析失败，请使用 UTF-8 CSV、TSV 或 XLSX。')
  return extractRows(parsed.data)
}
