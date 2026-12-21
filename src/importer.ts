import { entry,profile } from '../shared/model.mjs'
import { cities,degreeOf,keywords } from '../shared/agent.mjs'
import { uid,type Profile } from './data'

export async function extract(file:File) {
  if(file.size>12*1024*1024)throw Error('请使用 12 MB 以下的简历')
  if(file.name.toLowerCase().endsWith('.pdf')) {
    const pdf=await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const task=pdf.getDocument({data:await file.arrayBuffer(),useWorkerFetch:true,cMapUrl:`${location.origin}/cmaps/`,cMapPacked:true})
    try {
      const doc=await task.promise
      if(doc.numPages>40)throw Error('简历不能超过 40 页')
      const pages=[]
      for(let index=1;index<=doc.numPages;index++) {
        const content=await (await doc.getPage(index)).getTextContent()
        pages.push(content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':''):'').join(''))
      }
      const value=pages.join('\n').trim()
      if(!value)throw Error('扫描版 PDF 无可用文本，请先做 OCR 或粘贴文字')
      return value
    } finally {await task.destroy()}
  }
  if(file.name.toLowerCase().endsWith('.docx')) {
    const {unzipSync,strFromU8}=await import('fflate')
    const archive=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:part=>part.name==='word/document.xml' && part.originalSize<12000000})
    if(!archive['word/document.xml'])throw Error('无法读取正文，请改用 PDF 或粘贴文本')
    const doc=new DOMParser().parseFromString(strFromU8(archive['word/document.xml']),'application/xml')
    return [...doc.getElementsByTagName('w:p')].map(para=>[...para.getElementsByTagName('w:t')].map(value=>value.textContent).join('')).join('\n')
  }
  return file.text()
}

type Values=Record<string,string>
function fromJSON(text:string,label:string) {
  const raw=JSON.parse(text)
  if(raw.format!=='OpenJobAutofillProfileBackup') {
    if(raw.format!=='ApplyTrailResume')throw Error('仅支持投迹单份简历或 OpenJobAutofill 备份。完整备份请在设置中恢复。')
    return profile.parse({...raw.profile,id:uid(),label})
  }
  const sections=raw.profileV2?.sections
  const basic=sections?.basic?.values as Values
  if(!basic)throw Error('没有找到基本资料')
  const rows=(key:string)=>(sections[key]?.items||[]).map(({values}: {values:Values})=>entry.parse({
    org:values['学校']||values['公司']||values['项目名称'],role:values['专业']||values['职位'],degree:values['学历']||values['学位'],from:values['开始时间'],to:values['结束时间'],
    detail:['主修课程','专业课程','研究方向','工作内容','工作成果','本人职责','项目内容','项目成果','项目链接'].map(key=>values[key]).filter(Boolean).join('\n')
  }))
  return profile.parse({id:uid(),label,name:basic['姓名'],phone:basic['电话']||basic['手机'],email:basic['邮箱'],city:basic['现居住城市'],
    website:sections.basic.custom?.find((row:Values)=>row.label==='个人主页')?.value,education:rows('education'),work:[...rows('work'),...rows('internship')],projects:rows('project')})
}
export function parseResume(raw:string,label:string):Profile {
  const text=raw.trim()
  if(text.startsWith('{'))return fromJSON(text,label)
  if(!text || text.length>100000)throw Error('请输入有效的简历文本（10 万字以内）')
  const lines=text.split(/\n+/).map(line=>line.trim()).filter(Boolean)
  const header=lines.slice(0,6).join('\n')
  const name=header.match(/(?:姓名|名字|name)\s*[:：]?\s*([\u4e00-\u9fff]{2,5}|[a-z]+ [a-z]+)/i)?.[1] || lines.find(line=>/^[\u4e00-\u9fff]{2,4}$/.test(line)&&!/简历|信息|背景|经历|介绍|技能|意向|教育|评价|工作|项目/.test(line)) || ''
  const school=text.match(/[\u4e00-\u9fff]{2,14}(?:大学|学院)/)?.[0]?.replace(/^(毕业院校|教育背景|学校)/,'')
  const major=text.match(/(?:专业|major)\s*[:：]?\s*([\u4e00-\u9fffA-Za-z]{2,24})/i)?.[1]
  const section=(pattern:RegExp)=>text.match(pattern)?.[1]?.trim().split(/[\n|｜]/)[0].slice(0,160)
  const skills=section(/(?:技能|技术栈|skills)\s*[:：]\s*(.*)/i)
  return profile.parse({id:uid(),label,name,phone:text.match(/(?<!\d)1[3-9]\d(?:[ -]?\d){8}(?!\d)/)?.[0]?.replace(/[ -]/g,''),email:text.match(/[\w.%+-]+@[a-z\d.-]+\.[a-z]{2,}/i)?.[0],
    city:cities.find(city=>header.includes(city)),target:section(/(?:求职意向|目标岗位|应聘岗位)\s*[:：]\s*(.*)/),website:text.match(/https?:\/\/[^\s，。；|]+/)?.[0],github:text.match(/https?:\/\/github.com\/[\w-]+/i)?.[0],
    skills:skills || keywords(text).join('、'),intro:section(/(?:自我介绍|个人简介|自我评价)\s*[:：]\s*(.*)/),education:school?[entry.parse({org:school,role:major,degree:degreeOf(text)})]:[],original:text})
}
