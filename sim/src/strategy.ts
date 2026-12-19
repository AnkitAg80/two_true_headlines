export type Side = 'A' | 'B'
type Cell = { passes: number; size: number }
export type Table = Record<Side, Record<string, Cell>>
export type Move = { program: Side; passFrom: string; passTo: string }
type Option = { token: string; label: string }
export interface View {
  levels: {id: string; label: string}[]
  programs: Record<Side,string>
  story: {draftHeadline: string}
  commit: {question: string; claimToEvaluate: string; headlineOptions: Option[]; evidenceOptions: Option[]}
}
export const bots = ['expert','overall-truster','always-splitter','reverse-draft',
  'longest','shortest','fixed-slot','fitted-r3','fitted-r4','fitted-r5','fitted-gap',
  'random','random-swapper','greedy-planner'] as const
export type Bot = typeof bots[number]
export function random(seed: number) {
  let state = seed >>> 0
  return (n: number) => {
    if (!Number.isSafeInteger(n) || n < 1 || n > 2**32) throw Error('Invalid choice count')
    const limit = 2**32 - (2**32 % n)
    do {
      state = (state + 0x9e3779b9) >>> 0
      let z = state
      z = Math.imul(z ^ (z >>> 16), 0x21f0aaad)
      z = Math.imul(z ^ (z >>> 15), 0x735a2d97)
      z = (z ^ (z >>> 15)) >>> 0
      if (z < limit) return z % n
    } while (true)
  }
}
type Draw = ReturnType<typeof random>
const sides = ['A','B'] as const
const other = (side: Side) => side === 'A' ? 'B' : 'A'
function pooled(t: Table, side: Side) {
  return Object.values(t[side]).reduce((s,c)=>({passes:s.passes+c.passes,size:s.size+c.size}),{passes:0,size:0})
}
function diff(a: Cell,b: Cell) {
  return BigInt(a.passes)*BigInt(b.size)-BigInt(b.passes)*BigInt(a.size)
}
function winner(a: Cell,b: Cell,count=false): Side {
  const delta = count ? BigInt(a.passes)-BigInt(b.passes) : diff(a,b)
  if (!delta) throw Error('Tied comparison')
  return delta > 0n ? 'A' : 'B'
}
export function goal(t: Table) {
  return diff(pooled(t,'A'),pooled(t,'B')) < 0n &&
    Object.keys(t.A).every(id=>diff(t.A[id]!,t.B[id]!)>0n)
}
function legal(t: Table) {
  const moves: Move[] = []
  for (const program of sides) {
    const cells = t[program]
    for (const [passFrom,a] of Object.entries(cells))
      for (const [passTo,b] of Object.entries(cells))
        if (passFrom !== passTo && a.passes && b.passes < b.size)
          moves.push({program,passFrom,passTo})
  }
  return moves
}
function change(t: Table,m: Move,step: number) {
  t[m.program][m.passFrom]!.passes -= step
  t[m.program][m.passTo]!.passes += step
}
type Ratio = [bigint,bigint]
const compare = (a: Ratio,b: Ratio) => a[0]*b[1]-b[0]*a[1]
function worst(t: Table): Ratio {
  return Object.keys(t.A).map((id): Ratio => {
    const a=t.A[id]!, b=t.B[id]!
    return [diff(a,b),BigInt(a.size)*BigInt(b.size)]
  }).reduce((a,b)=>compare(a,b)<0n?a:b)
}
const signature = (t: Table) => sides.flatMap(p=>Object.values(t[p]).map(c=>c.passes)).join(',')
export function plan(start: Table, draw: Draw, walk=false, cap=100000) {
  const table=structuredClone(start), moves: Move[]=[]
  const visited=new Set<string>()
  while (!goal(table)) {
    if (moves.length>=cap) throw Error('Swap limit reached')
    const choices=legal(table)
    let move: Move | undefined
    if (walk) move=choices[draw(choices.length)]
    else {
      visited.add(signature(table))
      let best: Ratio | undefined
      for (const m of choices) {
        change(table,m,1)
        const score=worst(table)
        if (!visited.has(signature(table)) && (!best || compare(score,best)>0n)) {
          best=score
          move=m
        }
        change(table,m,-1)
      }
    }
    if (!move) throw Error('No unvisited legal move')
    change(table,move,1)
    moves.push(move)
  }
  return {moves,table}
}
function option(list: Option[], prefix: string) {
  const found=list.find(o=>o.label.startsWith(prefix))
  if (!found) throw Error('Missing template '+prefix)
  return found.token
}
function focal(view: View,t: Table,lead: Side) {
  const q=view.commit.question
  if (/had more|had fewer|lower on-time/.test(q)) {
    return view.levels.map(l=>l.id).reduce((a,b)=>{
      const x=t[lead][a]!,y=t[lead][b]!
      if (q.includes('lower on-time')) return diff(x,y)<0n?a:b
      return (x.size>y.size)===q.includes('had more') ? a:b
    })
  }
  const word=q.match(/Cite the (\w+)/i)?.[1]?.toLowerCase()
  const row=view.levels.find(l=>word && (l.label.toLowerCase().includes(word)||l.id.startsWith(word.slice(0,3))))
  if (!row) throw Error('Unrecognized evidence prompt '+q)
  return row.id
}
export function answers(bot: Bot,v: View,t: Table,draw: Draw) {
  const {question:q,claimToEvaluate:claim,headlineOptions:H,evidenceOptions:L}=v.commit
  const rows=v.levels.map(l=>l.id)
  const pick=(xs: Option[])=>{
    if (bot==='fixed-slot') return xs[0]!.token
    // Random draws should repeat even if the server reshuffles the four tokens.
    const sorted=[...xs].sort((a,b)=>a.label<b.label?-1:a.label>b.label?1:0)
    if (bot==='random') return sorted[draw(sorted.length)]!.token
    const lengths=sorted.map(o=>o.label.length)
    const target=(bot==='longest'?Math.max:Math.min)(...lengths)
    const ties=sorted.filter(o=>o.label.length===target)
    return ties[draw(ties.length)]!.token
  }
  const pair=(id:string)=>['A.'+id,'B.'+id]
  if (['longest','shortest','fixed-slot','random'].includes(bot)) {
    return {comparison:bot==='fixed-slot'||draw(2)===0?'overall':'by_level',
      numbers:pair(bot==='fixed-slot'?'overall':['overall',...rows][draw(rows.length+1)]!),
      headline:pick(H),limitation:pick(L)}
  }
  const draft=v.story.draftHeadline
  const trial=/randomized/.test(q)
  const count=/total made/.test(q)
  const lead=winner(pooled(t,'A'),pooled(t,'B'),count)
  const asksGroup=/Cite the .* (?:where|with the lower)|Cite the .* row\.$/.test(q) && !/matching row/.test(q)
  let group=asksGroup, row='overall', side=lead
  let limit=trial?2:/academic tracks/.test(claim)?1:/single/.test(claim)?0:3
  if (bot.startsWith('fitted-')) {
    const old=bot==='fitted-r3'
    group=old?q.includes('focusing on'):claim.includes('any single')
    const baseline=old?(draft.startsWith(v.programs.B)?'B':'A'):lead
    const keep=(bot==='fitted-r5'&&draft.includes('stands at')) ||
      (bot==='fitted-gap'&&/84% vs 76%/.test(draft))
    side=group&&!keep?other(baseline):baseline
    if (group) row=old ? v.levels.find(l=>q.includes(l.label))?.id??rows[0]! : rows[q.includes('fewer')?1:0]!
    limit=group?0:trial?2:3
  } else if (bot==='reverse-draft') {
    const within=/across both/.test(draft)
    group=!within
    const named=draft.split(' beat ')[0]!
    side=within ? other(named.includes(v.programs.B)?'B':'A') : other(lead)
    if (group) row=rows[0]!
    limit=group?0:3
  } else {
    if (bot==='overall-truster') group=false
    if (bot==='always-splitter') group=true
    if (group) {
      row=asksGroup?focal(v,t,lead):rows[0]!
      side=winner(t.A[row]!,t.B[row]!,count)
      if (rows.some(id=>winner(t.A[id]!,t.B[id]!,count)!==side)) throw Error('Mixed winners')
    }
  }
  const headline=option(H.filter(o=>o.label.includes(group?'in each group':'when combined')),side+' ')
  return {comparison:group?'by_level':'overall',numbers:pair(row),headline,
    limitation:option(L,['Observed','Different','Splitting','The recorded'][limit]!)}
}
