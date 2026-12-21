import { collect } from '../server/campus-sync.mjs'
import { install,refreshCampus } from '../server/campus.mjs'

try {
  const folder=process.argv[2]
  const summary=folder?install(await collect(folder)):await refreshCampus()
  console.log(JSON.stringify(summary,null,2))
}catch(error){console.error(error.message);process.exitCode=1}
