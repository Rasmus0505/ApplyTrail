export const cities = '北京 上海 广州 深圳 杭州 成都 武汉 重庆 西安 南京 苏州 长沙 香港 厦门 天津 合肥 郑州 青岛 福州 宁波 济南 无锡 东莞 大连 沈阳 珠海 佛山 海外 远程'.split(' ')
export const tokens = value => (value || '').split(/[\s,，、;；/|]+/).filter(Boolean)
export function directionChoices(value) {
  const choices=[]
  let current='',depth=0
  for(const char of value+'、') {
    if('（(【['.includes(char))depth++
    else if('）)】]'.includes(char))depth=Math.max(0,depth-1)
    if(!depth&&'、，,；;'.includes(char)) {
      const name=current.trim()
      if(name.length>=2&&name.length<=64&&!/见公告|详见|专业不限|以上学历|及以上|招聘公告/.test(name))choices.push(name)
      current=''
    }else current+=char
  }
  return [...new Set(choices)]
}
const terms = [
  'AI','大模型','Agent','RAG','Prompt','机器学习','深度学习','推荐系统','自然语言处理','算法','数据分析','数据挖掘','数据建模','数据可视化','数据仓库','商业分析','统计','计量经济学','金融','风控','市场调研','竞品分析','用户研究','用户增长','用户体验','项目管理','产品设计','产品规划','需求分析','产品原型','项目推进','内容运营','社群运营','新媒体','电商','广告','游戏','短视频','剪辑','视频制作','英语','日语','沟通','团队协作','跨部门','设计系统','交互设计','视觉设计','前端','后端','全栈','测试','云计算','网络安全','微服务','分布式','自动化','渲染','建模','动效',
  'A/B 测试','PRD','SQL','Excel','PPT','Tableau','Power BI','SPSS','Stata','Python','Java','JavaScript','TypeScript','React','Vue','Angular','Node.js','HTML','CSS','Go','C++','C#','Rust','Linux','MySQL','Redis','Kubernetes','Docker','Spark','Hadoop','PyTorch','TensorFlow','Swift','Android','iOS','Figma','Sketch','Axure','Photoshop','Illustrator','After Effects','Blender','Unity','Unreal','3D','B端','C端','SaaS','CRM','SEO','API','Git','AWS','Sales','Product Management','Marketing','Analytics','Communication','Research','Leadership','Engineering'
]
const synonyms = {
  'AI':['人工智能','artificial intelligence'],'大模型':['LLM','大语言模型'],'Agent':['智能体'],'A/B 测试':['A/B测试','AB测试','A/B testing'],
  '数据分析':['data analysis'],'用户研究':['用研','user research'],'需求分析':['需求调研'],'产品原型':['原型设计'],'英语':['English','CET-6','CET-4','雅思','六级','四级'],
  '团队协作':['团队合作'],'沟通':['communication'],'Go':['Golang'],'JavaScript':['JS'],'TypeScript':['TS'],'Photoshop':['PS'],'PPT':['PowerPoint']
}
export function includesTerm(value, term) {
  return [term,...(synonyms[term] || [])].some(word => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    return new RegExp(/^[a-z0-9]/i.test(word) ? `(?<![a-z0-9])${escaped}(?![a-z0-9])` : escaped,'i').test(value || '')
  })
}
export const keywords = text => terms.filter(term => includesTerm(text,term))

export function intent(input) {
  let query = input.trim().replace(/北京市|上海市|广州市|深圳市|杭州市|成都市/g, matched => matched.slice(0, -1))
  const excludePattern=/(?:不要|排除|不看|不含|不考虑|避开|(?:^|\s)[-－])([^\s，,。；]+)/g
  const excluded = [...query.matchAll(excludePattern)].map(match => match[1])
  query = query.replace(excludePattern,' ')
  const locations = cities.filter(city => query.includes(city))
  const type = /实习|intern\b/i.test(query) ? '实习' : /校招|应届|毕业生/.test(query) ? '校招' : /社招|全职/.test(query) ? '社招' : ''
  for (const city of locations) query = query.replaceAll(city,' ')
  query = query.replace(/(?:可以|只看|优先|想要|我想|请你|帮我|给我|寻找|搜索|推荐(?=几|一些|一下)|适合我|找一?下|找几?个|看看|找|在(?=\s)|或者|和|的|相关|方向|职位|岗位|工作|日常实习生?|实习生?|应届生?|校招|社招|全职|毕业生|\bintern\b)/gi,' ').replace(/[？?。！!，、,；]/g,' ').replace(/\s+/g,' ').trim()
  return { keyword:query, locations, type, excluded }
}

export function evidence(resume) {
  return [['技能',resume.skills],['简介',resume.intro],['语言',resume.languages],
    ...[...resume.work,...resume.projects,...resume.education].map(row => [row.org || row.role || '经历',[row.detail,row.role,row.org].join('\n')]),
    ['简历原文',resume.original]].filter(([,value]) => value?.trim())
}

export function degreeOf(value) {
  return value?.match(/博士|硕士|研究生|本科|大专|专科|高中|不限学历|学历不限/)?.[0] || ''
}
export function yearsOf(value) {
  const normalized = (value || '').replace(/[一二三四五六七八九十]/g,word=>String('一二三四五六七八九十'.indexOf(word)+1))
  return normalized.match(/(?:^|[^\d])(\d{1,2})(?:\s*[-~至–]\s*\d+)?\s*年(?:及以上|以上|及其以上|工作|相关|经验)/)?.[1] || ''
}
export function assess(item,resume,proof = evidence(resume)) {
  const description = `${item.title}\n${item.description}\n${item.requirements}`
  const needs = keywords(description)
  const matches = [], missing = [], flags = []
  for (const skill of needs) {
    const found = proof.find(([,content]) => includesTerm(content,skill))
    const context = description.split(/[\n。；]/).find(line=>includesTerm(line,skill))?.trim().slice(0,140)
    if (!found) { missing.push({skill,context}); continue }
    const [origin,content] = found
    const quote = content.split(/[\n。；]/).find(line=>includesTerm(line,skill))?.trim().slice(0,160)
    matches.push({skill,origin,quote,context})
  }
  const rank = degree => ['','高中','大专','本科','硕士','博士'].indexOf((degree || '').replace('研究生','硕士').replace('专科','大专'))
  const level = Math.max(0,...resume.education.map(edu => rank(degreeOf(edu.degree))))
  const required = degreeOf(item.degree) || degreeOf(item.requirements)
  if (rank(required)>0 && level && level<rank(required)) flags.push(`岗位提及${required}，请核对学历门槛`)
  const years = yearsOf(item.years || item.requirements)
  if (years && Number(years)>0 && (!resume.years || Number(resume.years)<Number(years))) flags.push(`核对 ${years} 年工作经验要求`)
  if (item.city && resume.cities && !tokens(resume.cities).some(city=>item.city.includes(city.replace(/市$/,'')))) flags.push('不在意向城市内')
  if (/已截止|停止招聘|不再招聘|no longer accepting/i.test(description)) flags.push('正文提示可能已截止')
  const ratio = needs.length && proof.length ? Math.round(matches.length / needs.length * 100) : null
  return { needs, matches, missing, flags, ratio }
}

export function draftFor(item,resume,kind) {
  const match = assess(item,resume)
  const unique = [...new Set(match.matches.map(entry => entry.quote))].slice(0,3)
  const focus = match.needs.slice(0,3).join('、') || item.title
  if (kind === 'interview') return [
    `为什么选择${item.company}的${item.title}？请结合「${focus}」说明。`,
    unique[0] ? `围绕「${unique[0]}」，你具体负责了什么？如果重做一次，如何衡量成效？` : `请举一个与${focus}相关的例子，说清背景、个人行动和结果。`,
    `入职前一个月，如何验证「${match.missing[0]?.context || item.description.slice(0,85) || item.title}」的优先级？`,
    `如果团队对${match.missing[0]?.skill || focus}有分歧，你会怎样做一个低成本实验？`,
    '反问：团队如何定义这个岗位前三个月的成功？'
  ].map((question,index)=>`${index+1}. ${question}`).join('\n\n')
  return [`${item.company}招聘团队，您好！`,
    `我${resume.name?'是'+resume.name+'，':''}想申请贵公司的${item.title}。我尤其关注这个岗位涉及的${focus}。`,
    unique.length ? `与岗位相关的经历和技能：\n${unique.map(line=>'• '+line).join('\n')}` : resume.intro || '【请补充一段真实经历，说明你解决的问题与结果】',
    `期待有机会与您进一步交流。感谢您的时间！`,[resume.name,resume.email,resume.website].filter(Boolean).join(' · ')].filter(Boolean).join('\n\n')
}

export function rankCandidates(jobs,resume,saved,query='') {
  const known=new Set(saved.map(item=>item.id))
  const directions=tokens(query||resume.target)
  const locations=tokens(resume.cities)
  const proof=evidence(resume)
  const candidates=[]
  for(const item of jobs) {
    if(known.has(item.id))continue
    const info=assess(item,resume,proof)
    const titles=directions.filter(word=>item.title.toLowerCase().includes(word.toLowerCase()))
    const location=locations.find(city=>item.city.includes(city.replace(/市$/,'')))
    const overlap=saved.filter(other=>other.company===item.company && !['已结束','已收藏'].includes(other.stage)).length
    const reasons=[]
    if(titles.length)reasons.push(`岗位名称含「${titles.join('、')}」`)
    if(location)reasons.push(`意向城市 ${location}`)
    if(info.matches.length)reasons.push(`简历可佐证 ${info.matches.length} 项：${info.matches.slice(0,4).map(hit=>hit.skill).join('、')}`)
    if(!reasons.length)reasons.push('符合搜索范围，尚无充分的个人匹配证据')
    const flags=[...info.flags]
    if(overlap)flags.push(`同公司有 ${overlap} 条流程，请确认志愿上限`)
    const score=(directions.length?Math.round(32*titles.length/directions.length):0)+(location?12:0)+Math.min(info.matches.length,6)*5+Math.round((info.ratio||0)*.25)-flags.length*14
    const quotes=[...new Map(info.matches.map(hit=>[hit.quote,hit])).values()]
    candidates.push({item,score,reasons,flags,missing:info.missing.slice(0,4).map(hit=>hit.skill),proof:quotes.slice(0,2)})
  }
  return candidates.sort((left,right)=>right.score-left.score || right.item.updated.localeCompare(left.item.updated))
}
