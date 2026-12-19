
import { readFileSync } from 'node:fs'
import { type Table,type View } from '../src/strategy.js'

const docs=readFileSync(new URL('../../docs/content.md',import.meta.url),'utf8').replaceAll('`','')
const options=[...docs.matchAll(/^  - \d: (.*?\.)(?: |$)/gm)].map(m=>m[1]!)
export const fixtures=docs.split('- **Outlet:**').slice(1).map((s,i)=>{
  const lines=s.split('Commit config')[0]!.split('\n').filter(x=>x.startsWith('|')&&x.includes(' = ')&&!x.includes('Combined'))
  const levels=lines.map(x=>({id:x.match(/\((\w+)\)/)![1]!,label:x.split('|')[1]!.split('(')[0]!.trim()}))
  const table:Table={A:{},B:{}}
  lines.forEach((x,j)=>{
    const cells=[...x.matchAll(/(\d+)\/(\d+) = /g)].map(m=>({passes:Number(m[1]),size:Number(m[2])}))
    table.A[levels[j]!.id]=cells[0]!
    table.B[levels[j]!.id]=cells[1]!
  })
  const metric=s.match(/metric: "(.*?)"/)![1]!
  const labels=options.map((x,k)=>({token:'opaque-'+k,label:x.replace('{metric}',metric)}))
  const v:View={levels,programs:{A:s.match(/Programs:\*\* A = (.*?),/ )![1]!,B:s.match(/, B = (.*)/)![1]!},
    story:{draftHeadline:s.match(/Draft headline:\*\* \*"(.*?)"/)![1]!},
    commit:{question:s.match(/Question:\*\* \*"(.*?)"/)![1]!,
      claimToEvaluate:s.match(/claimToEvaluate\):\*\* \*"(.*?)"/)![1]!,
      headlineOptions:labels.slice(0,4).reverse(),evidenceOptions:labels.slice(4).reverse()}}
  const key=JSON.parse(s.match(/answerKey\*?:?\*?\*? (.*)/)![1]!) as {headline:number;limitation:number;comparison:string;numbers:string[]}
  const expected={...key,headline:'opaque-'+key.headline,limitation:'opaque-'+(4+key.limitation)}
  const build=i>=3&&i<=8
  return {v,table,build,expected}
})

