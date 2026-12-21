import { readdirSync,readFileSync,writeFileSync,mkdirSync,lstatSync } from 'node:fs'
import { zipSync } from 'fflate'

const {version}=JSON.parse(readFileSync('package.json','utf8'))
const roots=[
  '.gitattributes','.gitignore','.github/workflows/check.yml','Start.cmd','Stop.cmd',
  'package.json','package-lock.json','tsconfig.json','vite.config.mjs','index.html','README.md','LICENSE',
  'public/flight.png','public/mark.svg','public/practice.html','docs/research.md','docs/illustration.md',
  'docs/discover.png','docs/shortlist.png','docs/campus.png','docs/assistant.png'
]
const files={}
for(const folder of ['src','server','shared','tests','scripts','extension']) {
  for(const name of readdirSync(folder)) {
    if(!/^[a-zA-Z0-9-]+(?:\.test)?\.(ts|tsx|mjs|js|css|ps1|html)$/.test(name) && name!=='manifest.json')continue
    roots.push(`${folder}/${name}`)
  }
}
for(const path of roots) {
  if(!lstatSync(path).isFile())throw Error(`不是常规文件：${path}`)
  const bytes=readFileSync(path)
  if(!path.endsWith('.png') && /(?:[a-z]:[\\/]Users[\\/]|sk-[\w-]{24,}|ghp_\w{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/i.test(bytes.toString('utf8')))throw Error(`发现疑似本机路径或密钥：${path}`)
  files[`ApplyTrail/${path}`]=bytes
}
mkdirSync('.runtime',{recursive:true})
if(!files['ApplyTrail/tests/core.test.mjs'])throw Error('缺少核心测试文件')
const archive=`.runtime/ApplyTrail-${version}-source.zip`
writeFileSync(archive,zipSync(files,{level:6}))
console.log(`${archive} · ${roots.length} files`)
