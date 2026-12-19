import {inflateRawSync} from 'node:zlib'
import type {Bot} from './strategy.js'

export interface Trial {
  bot:Bot
  seed:number
  condition:'editor'|'worked_example'
  form_order:'A_B'|'B_A'
  session_id:string
}
type Row=Record<string,string>
const fields=['comparison','numbers','headline','limitation'] as const

// Only the two controlled CSV members from our local server. Never extract files.
export function readExport(zip:Buffer) {
  const e=zip.lastIndexOf(Buffer.from([80,75,5,6]))
  if(e<0 || zip.readUInt16LE(e+10)!==2) throw Error('Expected paired export')
  let pos=zip.readUInt32LE(e+16)
  const files=new Map<string,Row[]>()
  for(let i=0;i<2;i++){
    if(zip.readUInt32LE(pos)!==0x02014b50) throw Error('Invalid directory')
    const method=zip.readUInt16LE(pos+10),size=zip.readUInt32LE(pos+20)
    const len=zip.readUInt16LE(pos+28), offset=zip.readUInt32LE(pos+42)
    const name=zip.toString('utf8',pos+46,pos+46+len)
    const begin=offset+30+zip.readUInt16LE(offset+26)+zip.readUInt16LE(offset+28)
    const packed=zip.subarray(begin,begin+size)
    if(method!==8 && method!==0) throw Error('Unexpected ZIP compression')
    const bytes=method===8?inflateRawSync(packed,{maxOutputLength:128*1024*1024}):packed
    if(bytes.length!==zip.readUInt32LE(pos+24)) throw Error('Truncated export')
    const lines=bytes.toString('utf8').trim().split(/\r?\n/)
    // Contract excludes free text, embedded commas and newlines.
    const split=(s:string)=>s.split(',').map(x=>x.replace(/^"|"$/g,''))
    const header=split(lines.shift()!)
    files.set(name,lines.map(line=>{
      const values=split(line)
      if(values.length!==header.length) throw Error('Unexpected CSV width')
      return Object.fromEntries(header.map((key,j)=>[key,values[j]!]))
    }))
    pos+=46+len+zip.readUInt16LE(pos+30)+zip.readUInt16LE(pos+32)
  }
  const sessions=files.get('enrollment.csv'), rows=files.get('export.csv')
  if(!sessions||!rows) throw Error('Missing CSV')
  return {sessions,rows}
}

function type(r:Row) {
  if(r.is_mediator==='1') return 'mediator'
  if(r.is_reversal==='1') return 'reversal'
  if(r.is_overall_correct==='1') return 'overall'
  return 'same winner'
}
const hits=(rs:Row[],field:string)=>rs.filter(r=>r[field]==='1').length
const rate=(n:number,d:number)=>d?n+'/'+d+' ('+(100*n/d).toFixed(1)+'%)':'–'
const sum=(rs:Row[])=>rs.reduce((n,r)=>n+Number(r.total),0)
function histogram(xs:number[]) {
  const counts=new Map<number,number>()
  for(const x of xs) counts.set(x,(counts.get(x)??0)+1)
  return [...counts].sort(([x],[y])=>x-y).map(([k,v])=>k+' × '+v).join(', ')
}
export function report(trials:Trial[],sessions:Row[],rows:Row[]) {
  const byId=new Map(trials.map(t=>[t.session_id,t]))
  const grouped=new Map<string,Row[]>()
  if (byId.size!==trials.length || sessions.length!==trials.length ||
      new Set(sessions.map(r=>r.session_id)).size!==trials.length) throw Error('Unexpected enrollment')
  for(const r of rows) {
    if(!byId.has(r.session_id!)) throw Error('Unknown response')
    if(fields.some(f=>!['0','1'].includes(r['score_'+f]!)) ||
      fields.reduce((s,f)=>s+Number(r['score_'+f]),0)!==Number(r.total)) throw Error('Invalid score')
    const list=grouped.get(r.session_id!)??[]
    list.push(r)
    grouped.set(r.session_id!,list)
  }
  const groups=new Map<string,Row[]>()
  const nulls:number[]=[]
  for(const s of sessions) {
    const t=byId.get(s.session_id!), rs=grouped.get(s.session_id!)??[]
    if(!t || t.condition!==s.condition || t.form_order!==s.form_order || s.status!=='complete' ||
      s.accepted_count!=='13'||new Set(rs.map(r=>r.case_id)).size!==13||rs.length!==13||
      ['pre','practice','post','delayed'].some((p,i)=>rs.filter(r=>r.phase===p).length!==[3,4,3,3][i]))
      throw Error('Incomplete or mismatched simulation')
    const test=rs.filter(r=>r.phase!=='practice')
    if(t.bot==='random') nulls.push(sum(test))
    const key=t.bot+' / '+t.condition
    if(!groups.has(key)) groups.set(key,[])
    groups.get(key)!.push(...rs)
  }
  const lines=['# Strategy bots','',
    'Synthetic HTTP sessions only. No human learning effect was tested. Scores use the isolated server export after its delayed gate.',
    '',trials.length+' completed paths. Each has three pre, four practice, three post and three delayed responses. Both form orders are included. Scores below exclude practice.',
    '','The reverse-draft bot opposes the visible pooled lead on unnamed drafts. Fitted R3 defaults to A. R4 reverses on the individual cue. R5 and the gap variant keep the leader on “stands at” and “84% vs 76%” respectively. Surface ties use seeded draws. Movement bots answer like the expert.',
    '','| Strategy / arm | Item type | Points | Comparison | Evidence | Headline | Limitation | False alarms |',
    '|---|---|---:|---:|---:|---:|---:|---:|']
  const bugs=new Set<string>()
  const walks:string[]=[]
  for(const [key,rs] of groups) {
    const bot=key.split(' / ')[0]!
    const tests=rs.filter(r=>r.phase!=='practice')
    if(bot==='expert' && sum(rs)!==4*rs.length) bugs.add(key+' missed a required response point')
    if(!['expert','random-swapper','greedy-planner'].includes(bot)&&sum(tests)===4*tests.length)
      bugs.add(key+' matched a perfect expert')
    for(const item of ['reversal','same winner','overall','mediator']) {
      const a=tests.filter(r=>type(r)===item), n=a.length
      if(n*9!==tests.length*(item==='mediator'?1:item==='same winner'?2:3)) throw Error('Wrong item count for '+item)
      const h=hits(a,'score_headline'), fa=hits(a,'false_alarm')
      lines.push('| '+[key,item,rate(sum(a),4*n),...fields.map(f=>rate(hits(a,'score_'+f),n)),item==='overall'?rate(fa,n):'–'].join(' | ')+' |')
      if(bot==='expert' && sum(a)!==4*n) bugs.add(key+' missed '+item)
      if(bot==='always-splitter' && ((item==='overall'&&fa!==n)||(item==='mediator'&&h!==0))) bugs.add(key+' unexpected '+item)
      if(bot==='overall-truster' && ((item==='overall'&&sum(a)!==4*n)||(item==='reversal'&&h!==0))) bugs.add(key+' unexpected '+item)
    }
    if(bot==='reverse-draft' && hits(tests,'score_headline')*4>tests.length) bugs.add(key+' exceeds headline chance')
    if(['longest','shortest','fixed-slot'].includes(bot)) {
      for(const f of ['headline','limitation']) if(hits(tests,'score_'+f)*10>3*tests.length) bugs.add(key+' exceeds 30% on '+f)
    }
    if(bot.startsWith('fitted-')) {
      for(const [i,f] of fields.entries()) if(hits(tests,'score_'+f)*[2,3,4,4][i]!>tests.length) bugs.add(key+' exceeds chance on '+f)
      const probes=tests.filter(r=>r.phase!=='delayed'&&['reversal','same winner'].includes(type(r)))
      if(2*hits(probes,'score_headline')>probes.length) bugs.add(key+' beats subgroup discrimination chance')
    }
    if(key.endsWith('/ editor') && ['greedy-planner','random-swapper'].includes(bot)) {
      const xs=rs.filter(r=>r.moves_to_goal).map(r=>Number(r.moves_to_goal))
      if(!xs.length || xs.some(x=>!Number.isSafeInteger(x)||x<2)) throw Error('Bad moves_to_goal')
      walks.push('- '+key+' — '+histogram(xs))
      if(bot==='greedy-planner'&&xs.some(x=>x>4)) bugs.add(key+' exceeds twice minimum')
    }
  }
  return [...lines,'','## Random null','',
    'Private points out of 36, shown as score × session count. '+nulls.length+' sessions. Uniform choices imply 1/2 comparison, 1/3 evidence and 1/4 per four-option field. Expected total is 12/36.',
    '',histogram(nulls),'','## Main build','',
    'First-goal moves × session count. Independent shortest path is two moves. Worked examples make no swaps.',...walks,
    '','## Expected-band violations','',
    ...(bugs.size?[...bugs].map(x=>'- BUG — '+x):['None detected.']),
    '','Observed surface scores can fluctuate with display order. Investigate flags before making instrument claims.',''].join('\n')
}
