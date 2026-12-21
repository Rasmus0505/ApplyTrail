const byId=id=>document.getElementById(id)
const statusText=text=>{byId('status').textContent=text}
let token,tab,records=[],capture
function show(connected) {
  byId('pair').hidden=connected
  byId('tools').hidden=!connected
  byId('fill').hidden=true
}
async function api(path,body={}) {
  const res=await fetch('http://127.0.0.1:18691/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Trail':token || ''},body:JSON.stringify(body)}).catch(()=>{throw Error('请先启动投迹工作台')})
  const result=await res.json()
  if(res.status===403) show(false)
  if(!res.ok) throw Error(result.error)
  return result
}
async function execute(action,rows=[]) {
  const [active]=await chrome.tabs.query({active:true,currentWindow:true})
  if(!active?.url || !(/^https:\/\//.test(active.url) || active.url==='http://127.0.0.1:18691/practice.html')) throw Error('请在 HTTPS 招聘页面或练习页打开扩展')
  if(action==='fill' && (active.id!==tab?.id || active.url!==tab.url)) throw Error('页面已变，请重新扫描')
  tab=active
  byId('site').textContent=new URL(active.url).host
  const target={tabId:active.id}
  await chrome.scripting.executeScript({target,files:['engine.js']})
  const [response]=await chrome.scripting.executeScript({target,func:(name,items,url)=>location.href===url?globalThis.applyTrail[name](items):null,args:[action,rows,active.url]})
  if(response.result==null) throw Error('网页已切换，请重新扫描')
  return response.result
}
function bind(id,action) {
  byId(id).onclick=async()=>{
    statusText('')
    document.querySelectorAll('button').forEach(button=>button.disabled=true)
    try {await action()} catch(error) {statusText(error.message)}
    finally {document.querySelectorAll('button').forEach(button=>button.disabled=false)}
  }
}
chrome.storage.session.get('token').then(data=>{token=data.token;show(!!token)})
bind('connect',async()=>{
  const result=await api('connect',{code:byId('code').value.trim().toUpperCase()})
  token=result.token
  await chrome.storage.session.set({token})
  show(true)
  statusText('连接成功')
})
bind('scan',async()=>{
  byId('save').hidden=true
  byId('fill').hidden=true
  byId('rows').replaceChildren()
  const fields=await execute('scan')
  const profile=await api('profile')
  byId('site').textContent+=` · ${profile.label} · ${fields.length} 个字段`
  records=applyTrail.plan(fields,profile)
  const choices=applyTrail.choices(profile)
  for(const record of records) {
    const row=document.createElement('div')
    row.className='row'
    const label=document.createElement('label')
    const checkbox=document.createElement('input')
    checkbox.type='checkbox'
    checkbox.disabled=record.locked || record.occupied
    checkbox.checked=record.selected
    checkbox.onchange=()=>{record.selected=checkbox.checked}
    label.append(checkbox,document.createTextNode(`${record.label} · ${record.reason || record.source}`))
    row.append(label)
    if(!checkbox.disabled) {
      const input=document.createElement('input')
      input.value=record.value
      input.placeholder='填写本次内容'
      input.oninput=()=>{record.value=input.value;checkbox.checked=record.selected=!!input.value}
      const select=document.createElement('select')
      select.add(new Option('从资料中选择…',''))
      choices.forEach(option=>select.add(new Option(option.source,option.value)))
      select.onchange=()=>{input.value=select.value;input.oninput()}
      row.append(select,input)
    }
    byId('rows').append(row)
  }
  byId('fill').hidden=!fields.length
  statusText(fields.length?'核对网站和勾选内容后再填入。':'没有发现表单；请进入填写步骤再试。')
})
bind('fill',async()=>{
  const items=records.filter(record=>record.selected).map(({index,revision,label,value})=>({index,revision,label,value}))
  if(!items.length) throw Error('请勾选要填入的字段')
  const result=await execute('fill',items)
  const failed=result.filter(row=>!row.ok)
  byId('fill').hidden=true
  byId('rows').replaceChildren()
  statusText(`已核对 ${result.length-failed.length} 项。${failed.map(row=>records.find(record=>record.index===row.index).label+'：'+row.reason).join('；')} 请在网页中最终确认。`)
})
bind('undo',async()=>{statusText(`已撤销 ${await execute('undo')} 项`);byId('rows').replaceChildren();byId('fill').hidden=true})
const clipKeys=['company','title','city','url','description']
bind('clip',async()=>{
  byId('rows').replaceChildren()
  byId('fill').hidden=true
  capture=await execute('capture')
  for(const key of clipKeys) byId(key).value=capture[key]
  byId('save').hidden=false
})
bind('bookmark',async()=>{
  for(const key of clipKeys) capture[key]=byId(key).value.trim()
  if(!capture.company || !capture.title) throw Error('请补全公司和岗位名称')
  statusText((await api('clip',capture)).message)
  byId('save').hidden=true
})
