(() => {
  if (globalThis.applyTrail) return
  const fields = [
    ['firstName','英文名 / First name',/firstname|givenname|英文名$/],
    ['lastName','英文姓 / Last name',/lastname|surname|familyname|英文姓$/],
    ['email','邮箱',/邮箱|电子邮件|email/],['phone','手机',/手机|联系电话|电话号码|^电话$|phone|mobile|^tel$/],
    ['github','GitHub',/github/],['linkedin','LinkedIn',/linkedin/],['website','作品集',/个人主页|作品集|个人网站|portfolio|website|homepage/],
    ['city','现居城市',/现居|居住城市|当前城市|^城市$|currentlocation|^city$|^location$/],
    ['cities','意向城市',/意向城市|期望城市|期望工作地点|preferredlocation/],
    ['target','求职方向',/意向岗位|目标岗位|期望职位|求职意向|desiredposition/],
    ['education.org','学校',/学校|毕业院校|就读院校|院校名称|^院校$|university|college|school/],
    ['education.role','专业',/专业名称|所学专业|^专业$|主修|major|fieldofstudy/],
    ['education.degree','学历',/学历|学位|degree|educationlevel/],
    ['education.from','入学时间',/入学时间|入学日期|enrollmentdate/],
    ['education.to','毕业时间',/毕业时间|毕业日期|graduationdate|graduationyear/],
    ['education.detail','教育补充',/在校经历|主修课程|教育描述/],
    ['projects.org','项目名称',/项目名|projectname|projecttitle/],['projects.role','项目角色',/担任角色|项目角色|projectrole/],
    ['projects.detail','项目描述',/项目描述|项目介绍|项目内容|projectdescription/],
    ['work.org','公司',/公司名|单位名称|工作单位|实习单位|^公司$|company|employer|organization/],
    ['work.role','职位',/职位名|岗位名称|职务|^职位$|^岗位$|jobtitle|positiontitle|currenttitle|^title$/],
    ['work.detail','工作描述',/工作描述|工作内容|实习内容|职责描述|岗位职责|responsibilities|jobdescription/],
    ['work.from','入职时间',/入职时间|入职日期/],['work.to','离职时间',/离职时间|离职日期/],
    ['skills','技能',/掌握技能|专业技能|个人技能|技能特长|^技能$|skills/],['languages','语言能力',/语言能力|外语水平|languages/],
    ['years','工作年限',/工作年限|工作年数|yearsofexperience/],['intro','自我介绍',/自我评价|个人介绍|自我介绍|个人简介|aboutyou|summary|bio$/],
    ['name','姓名',/姓名|中文名|真实名字|fullname|yourname|realname|^name$/]
  ]
  const sensitive = /证件|身份|护照|密码|验证码|验证码|登录|同意|隐私|承诺|声明|条款|政治|党派|民族|健康|婚姻|性别|出生|年龄|种族|宗教|残疾|病史|薪资|薪酬|期望工资|薪水|工资|家属|紧急|亲属|亲友|证明人|推荐人|联系人姓名|是否|监护|父亲|母亲|签名|银行|银行卡|签证|国籍|password|passcode|captcha|securitycode|otp|login|consent|agree|accept|visa|veteran|disability|disabilities|sexual|gender|race|ethnic|salary|authorize|sponsor|citizen|passport|ssn|nationalid|signature|referrer|emergency|birth|pronoun|terms/i
  const compact = value => (value || '').toLowerCase().replace(/[\s\-_：:*＊·（）()【】/]/g,'').replace(/^(请输入|请选择|请填写|填写|pleaseenter|enter|select)/,'').replace(/必填|选填|required|optional/g,'')
  const labelText = element => {
    const copy=element?.cloneNode(true)
    copy?.querySelectorAll('input,textarea,select,button,script,style').forEach(child=>child.remove())
    return copy?.textContent?.trim().replace(/\s+/g,' ').slice(0,140) || ''
  }
  function controls(root) {
    const result=[]
    for (const node of root.querySelectorAll('*')) {
      if (node.shadowRoot) result.push(...controls(node.shadowRoot))
      if (!node.matches('input,textarea,select,[contenteditable="true"]') || node.matches('[type=hidden],[type=button],[type=submit],[type=reset],[type=image],[type=color],[type=range]')) continue
      if (!node.getClientRects().length || !node.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true}) || node.closest('[inert],[aria-hidden="true"]')) continue
      result.push(node)
    }
    return result
  }
  function describe(node,index) {
    const parent=node.closest('.form-item,.el-form-item,.ant-form-item,.form-group,[role=group]') || node.parentElement
    const labelled=node.getAttribute('aria-labelledby')?.split(' ').map(id=>labelText(node.getRootNode().getElementById(id))).join(' ')
    const group=labelText(node.closest('fieldset')?.querySelector('legend')) || labelText(parent?.querySelector('legend,[role=heading]'))
    const label=(node.type==='radio' ? group : '') || labelText(node.labels?.[0]) || node.getAttribute('aria-label') || labelled ||
      labelText(parent?.querySelector(':scope > label,:scope > .label,:scope > .ant-form-item-label')) || node.placeholder || node.name || node.id || `未命名字段 ${index+1}`
    const type=node.type || 'text'
    const required=!!node.required || node.getAttribute('aria-required')==='true' || /[*＊]|必填/.test(label)
    const radio=type==='radio'
    const options=radio ? controlsForRadio(node).map(input=>labelText(input.labels?.[0]) || input.value) : node.options ? [...node.options].map(option=>option.text.trim()) : []
    const login=node.form?.querySelector('input[type=password]')
    const locked=Boolean(login || node.matches(':disabled,[readonly],[aria-disabled=true],[aria-readonly=true]') || type==='password' || type==='checkbox' || type==='file' || node.multiple || sensitive.test(compact([label,node.name,node.id,node.placeholder,node.autocomplete,group].join(' '))))
    const occupied=radio ? controlsForRadio(node).some(input=>input.checked) : Boolean((node.isContentEditable ? node.innerText : node.value)?.trim())
    return {index,label:label.slice(0,140),group,type,required,locked,occupied,options,limit:node.maxLength,
      hints:[label,node.placeholder,node.autocomplete,node.name,node.id,type==='email'?'email':''].filter(Boolean).map(compact)}
  }
  function controlsForRadio(node) {
    return node.name ? [...node.getRootNode().querySelectorAll('input[type=radio]')].filter(other=>other.name===node.name && other.form===node.form && other.getClientRects().length) : [node]
  }
  const optionFor = (options,value) => {
    const aliases={本科:['学士','大学本科',"bachelor'sdegree",'bachelor'],硕士:['硕士研究生',"master'sdegree",'master'],博士:['博士研究生','phd'],大专:['专科','大学专科']}
    const target=[compact(value),...(aliases[value] || [])]
    return options.findIndex(option=>target.includes(compact(option)))
  }
  function lookup(row) {
    const prefix=/教育|学校|education/i.test(row.group)?'education':/项目|project/i.test(row.group)?'projects':/工作|实习|work|experience/i.test(row.group)?'work':''
    for (const hint of row.hints) {
      if(prefix && /开始时间|起始时间|开始日期|startdate|^from$/.test(hint)) return `${prefix}.from`
      if(prefix && /结束时间|结束日期|enddate|^to$/.test(hint)) return `${prefix}.to`
      if(prefix && /^(描述|内容|description)$/.test(hint)) return `${prefix}.detail`
      const field=fields.find(([, ,pattern])=>pattern.test(hint))
      if (field) return field[0]
    }
  }
  function choices(profile) {
    const result=[]
    for(const [key,label] of fields) {
      if(key.includes('.')) {
        const [section,field]=key.split('.')
        profile[section]?.forEach((entry,index)=>{
          if(entry[field]) result.push({key:`${key}.${index}`,source:`${label} ${index+1}`,value:entry[field]})
        })
      } else if(profile[key]) result.push({key,source:label,value:profile[key]})
    }
    profile.answers?.forEach((answer,index)=>{
      if(answer.question && answer.answer) result.push({key:`answer.${index}`,source:answer.question,value:answer.answer})
    })
    return result
  }
  const previous = new Map()
  let snapshot = new Map()
  const revision=crypto.randomUUID()
  function scan() {
    const rows=[]
    const count=new Map()
    snapshot=new Map()
    controls(document).forEach((node,index)=>{
      if(node.type==='radio' && node!==controlsForRadio(node)[0]) return
      const row=describe(node,index)
      let key=lookup(row)
      if (key?.includes('.')) {
        const ordinal=count.get(key) || 0
        count.set(key,ordinal+1)
        key+=`.${ordinal}`
      }
      snapshot.set(index,{node,label:row.label,key})
      const {hints,...publicRow}=row
      rows.push({...publicRow,key,revision})
    })
    return rows
  }
  function plan(rows,profile) {
    const available=choices(profile)
    return rows.map(row=>{
      const matched=available.find(option=>option.key===row.key) || available.find(option=>option.key.startsWith('answer.') && compact(option.source)===compact(row.label))
      let value=matched?.value || ''
      if (row.type==='month') value=value.slice(0,7)
      if (/graduationyear/i.test(compact(row.label))) value=value.slice(0,4)
      const reason= row.locked ? '人工处理' : row.occupied ? '保留原值' : !value ? '待补充' : row.options.length && optionFor(row.options,value)===-1 ? '选项不符' :
        row.limit>0 && value.length>row.limit ? '内容过长' : row.type==='date' && !/^\d{4}-\d\d-\d\d$/.test(value) ? '需具体日期' : ''
      return {...row,source:matched?.source || '',value:row.locked || row.occupied?'':value,reason,selected:!reason}
    })
  }
  function write(node,value) {
    if(node.isContentEditable) node.innerText=value
    else {
      const attribute=node.type==='radio'?'checked':'value'
      const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),attribute)?.set
      if(!setter) throw Error('不支持')
      setter.call(node,value)
    }
    node.dispatchEvent(new Event('input',{bubbles:true,composed:true}))
    node.dispatchEvent(new Event('change',{bubbles:true,composed:true}))
  }
  const current=node=>node.type==='radio'?node.checked:node.isContentEditable?node.innerText:node.value
  async function fill(records) {
    const results=[]
    if(records.length) previous.clear()
    for (const record of records) {
      const {index,value,label}=record
      try {
        let node=snapshot.get(index)?.node
        if(record.revision!==revision || !node?.isConnected || !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) || !value.trim()) throw Error('页面变化，请重新扫描')
        const row=describe(node,index)
        if(row.label!==label || row.locked || row.occupied) throw Error('已变化，未覆盖')
        if(row.limit>0 && value.length>row.limit) throw Error('内容过长')
        let next=value
        if(row.options.length) {
          const option=optionFor(row.options,value)
          if(option===-1) throw Error('选项不符')
          if(row.type==='radio') {
            node=controlsForRadio(node)[option]
            if(describe(node,index).locked) throw Error('需手动选择')
            next=true
          } else {
            if(node.options[option].disabled) throw Error('选项不可用')
            next=node.options[option].value
          }
        }
        const before=current(node)
        write(node,next)
        previous.set(node,{before,next})
        results.push({index,ok:true})
      } catch(error) {results.push({index,ok:false,reason:error.message})}
    }
    await new Promise(resolve=>setTimeout(resolve,240))
    for(const result of results.filter(result=>result.ok)) {
      const node=snapshot.get(result.index).node
      const actual=node.type==='radio'?controlsForRadio(node).find(input=>previous.has(input)):node
      if(!actual?.isConnected || current(actual)!==previous.get(actual)?.next || actual.validity?.valid===false) {
        result.ok=false;result.reason='请在网站核对'
      }
    }
    return results
  }
  function undo() {
    let count=0
    for (const [node,{before,next}] of previous) {
      if(node.isConnected && current(node)===next) { write(node,before);count++ }
    }
    previous.clear()
    return count
  }
  function capture() {
    const postings=[]
    function visit(value) {
      if(Array.isArray(value)) value.forEach(visit)
      else if(value && typeof value==='object') {
        if([value['@type']].flat().includes('JobPosting')) postings.push(value)
        if(value['@graph']) visit(value['@graph'])
      }
    }
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {visit(JSON.parse(script.textContent))} catch {}
    }
    const post=postings[0]
    const title=post?.title || document.querySelector('h1')?.innerText || document.querySelector('meta[property="og:title"]')?.content || document.title
    const company=post?.hiringOrganization?.name || document.querySelector('meta[property="og:site_name"]')?.content || ''
    const city=[post?.jobLocation].flat().map(location=>location?.address?.addressLocality).filter(Boolean).join('、')
    const description=post?.description?.replace(/<[^>]+>/g,'\n') || getSelection()?.toString() || document.querySelector('article,main,[class*="job-detail"],[class*="jobDetail"]')?.innerText || document.body.innerText
    const url=new URL(location.href)
    for(const key of [...url.searchParams.keys()]) if(/token|session|auth|email|code|utm_|ticket/i.test(key)) url.searchParams.delete(key)
    return {title:title.slice(0,220),company,city,description:description.replace(/\n\s*\n/g,'\n').trim().slice(0,18000),url:url.href,deadline:post?.validThrough?.slice(0,10) || ''}
  }
  globalThis.applyTrail={scan,plan,choices,fill,undo,capture}
})()
