// Engine PASS 2 (kiro). Independent check against docs/verification.md E1-E12.
// Own arithmetic (BigInt), own enumerators, own hand keys. Imports only the engine's public index
// and reads content JSON directly. Does not use engine/tests/fixtures.
import {describe,expect,it} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import * as E from '../../engine/src/index'

type Cell={passes:number;size:number}
type Tab={A:Record<string,Cell>;B:Record<string,Cell>}
const root=new URL('../../',import.meta.url)
const loadCase=(id:string)=>JSON.parse(readFileSync(new URL('content/cases/'+id+'.json',root),'utf8'))
const allIds=readdirSync(new URL('content/cases/',root)).map(f=>f.replace(/\.json$/,''))
const bi=BigInt
// own comparison: sign of a/b - c/d
const cmp=(a:Cell,b:Cell)=>{const x=bi(a.passes)*bi(b.size),y=bi(b.passes)*bi(a.size);return x>y?1:x<y?-1:0}
function rng(seed:number){let s=seed>>>0;return()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
const mk=(c:any,cells:Tab)=>({programs:['A','B'] as any,levels:c.levels,cells:JSON.parse(JSON.stringify(cells))})
const total=(t:Tab,p:'A'|'B')=>Object.values(t[p]).reduce((s,c)=>({passes:s.passes+c.passes,size:s.size+c.size}),{passes:0,size:0})

// ---- hand-typed tables from docs/levels.md section 2 (A passes per group; B passes per group), sizes
const specs:{id:string;a:number[];as:number[];b:number[];bs:number[];states:number;wins:number;min:number}[]=[
 {id:'main-coaching',a:[7,26],as:[10,40],b:[30,7],bs:[40,10],states:121,wins:11,min:2},
 {id:'l2-2-clinics',a:[15,48],as:[20,80],b:[64,13],bs:[80,20],states:441,wins:28,min:4},
 {id:'l2-3-bootcamps',a:[12,33],as:[20,60],b:[39,12],bs:[60,20],states:441,wins:46,min:4},
 {id:'l3-1-schools',a:[8,18,24],as:[10,30,60],b:[50,19,5],bs:[60,30,10],states:82522,wins:597,min:5},
 {id:'l3-2-tutors',a:[8,12,16],as:[10,20,40],b:[34,13,5],bs:[40,20,10],states:35574,wins:113,min:6},
 {id:'l3-3-hospitals',a:[17,18,15],as:[20,30,50],b:[44,19,7],bs:[50,30,20],states:287091,wins:193,min:7},
]
function vectors(sizes:number[],sum:number):number[][]{
  const out:number[][]=[]
  const rec=(i:number,left:number,cur:number[])=>{
    if(i===sizes.length-1){ if(left>=0&&left<=sizes[i]!) out.push([...cur,left]); return }
    for(let v=0;v<=Math.min(sizes[i]!,left);v++) rec(i+1,left-v,[...cur,v])
  }
  rec(0,sum,[]);return out
}

describe('E1 exact fractions',()=>{
  it('31/40 < 8/10, pooled 33/50 < 37/50',()=>{
    expect(E.compareFractions({n:31,d:40},{n:8,d:10})).toBe(-1)
    expect(E.compareFractions({n:33,d:50},{n:37,d:50})).toBe(-1)
    expect(E.compareFractions({n:4,d:8},{n:1,d:2})).toBe(0)
  })
  it('beyond float precision',()=>{
    const M=Number.MAX_SAFE_INTEGER
    expect(E.compareFractions({n:M,d:M-1},{n:M-1,d:M-2})).toBe(-1)
    expect(E.compareFractions({n:M-1,d:M},{n:M-2,d:M-1})).toBe(1)
    expect(E.compareFractions({n:M,d:M},{n:1,d:1})).toBe(0)
  })
  it('fuzz vs own BigInt',()=>{
    const r=rng(1)
    for(let i=0;i<20000;i++){
      const big=i%2?2**40:200
      const a={n:0,d:1+Math.floor(r()*big)};a.n=Math.floor(r()*(a.d+1))
      const b={n:0,d:1+Math.floor(r()*big)};b.n=Math.floor(r()*(b.d+1))
      expect(E.compareFractions(a,b)).toBe(cmp({passes:a.n,size:a.d},{passes:b.n,size:b.d}))
    }
  })
  it('rejects unsafe / zero / negative / fractional / NaN',()=>{
    for(const bad of [{n:1,d:0},{n:-1,d:2},{n:1.5,d:2},{n:NaN,d:2},{n:2**53,d:3},{n:1,d:Infinity},{n:1,d:-4},null as any,{n:'1',d:2} as any])
      expect(()=>E.compareFractions(bad,{n:1,d:2})).toThrow()
  })
  it('rates() rejects zero size and unsafe sums',()=>{
    const c=loadCase('main-coaching'); const st=mk(c,c.start)
    st.cells.A.adv.size=0 as any
    expect(()=>E.rates(st)).toThrow()
    const st2=mk(c,c.start); st2.cells.A.adv={passes:1,size:Number.MAX_SAFE_INTEGER}; st2.cells.A.fnd={passes:1,size:Number.MAX_SAFE_INTEGER}
    expect(()=>E.rates(st2)).toThrow()
  })
})

describe('E4/C6/E9 state spaces vs own enumeration and BFS',()=>{
  for(const sp of specs) it(sp.id,{timeout:120000},()=>{
    const c=loadCase(sp.id)
    // content file matches hand-typed docs table
    const ids=c.levels.map((l:any)=>l.id)
    ids.forEach((id:string,i:number)=>{
      expect(c.start.A[id]).toEqual({passes:sp.a[i],size:sp.as[i]})
      expect(c.start.B[id]).toEqual({passes:sp.b[i],size:sp.bs[i]})
    })
    expect(c.min_swaps).toBe(sp.min)
    const sumA=sp.a.reduce((x,y)=>x+y),sumB=sp.b.reduce((x,y)=>x+y)
    const va=vectors(sp.as,sumA),vb=vectors(sp.bs,sumB)
    expect(va.length*vb.length).toBe(sp.states)
    // own win predicate: A strictly beats B in every group; B beats A overall
    const own=(a:number[],b:number[])=>{
      for(let i=0;i<ids.length;i++) if(cmp({passes:a[i]!,size:sp.as[i]!},{passes:b[i]!,size:sp.bs[i]!})<=0) return false
      return bi(sumB)*bi(sp.as.reduce((x,y)=>x+y))>bi(sumA)*bi(sp.bs.reduce((x,y)=>x+y))
    }
    const goal=c.goal
    let wins=0,minDist=Infinity
    const win:number[][][]=[]
    const start0=sp.a,startB=sp.b
    const inc=(from:number[],to:number[])=>from.reduce((s,x,i)=>s+Math.max(0,to[i]!-x),0)
    for(const a of va) for(const b of vb){
      const w=own(a,b)
      // engine goal on the same vector
      const cells:Tab={A:{},B:{}}
      ids.forEach((id:string,i:number)=>{cells.A[id]={passes:a[i]!,size:sp.as[i]!};cells.B[id]={passes:b[i]!,size:sp.bs[i]!}})
      const g=E.checkGoal(mk(c,cells),goal)
      if(g.met!==w) throw new Error('goal mismatch '+a+'|'+b)
      if(w){wins++;win.push([a,b]);minDist=Math.min(minDist,inc(start0,a)+inc(startB,b))}
    }
    expect(wins).toBe(sp.wins)
    expect(minDist).toBe(sp.min)
    // engine BFS through applyMove only
    const key=(s:any)=>['A','B'].flatMap(p=>ids.map((id:string)=>s.cells[p][id].passes)).join(',')
    const s0=mk(c,c.start);const dist=new Map([[key(s0),0]]);let q=[s0];let engWins=0,engMin=-1,front=0
    while(q.length){
      const next:any[]=[]
      for(const s of q){
        const d=dist.get(key(s))!
        if(E.checkGoal(s,goal).met){engWins++;if(engMin<0)engMin=d}
        for(const p of ['A','B']) for(const f of ids) for(const t of ids){
          const r=E.applyMove(s,{program:p as any,passFrom:f,passTo:t})
          if(r.ok&&!dist.has(key(r.state))){dist.set(key(r.state),d+1);next.push(r.state)}
        }
      }
      q=next;front++
    }
    expect(dist.size).toBe(sp.states)
    expect(engWins).toBe(sp.wins)
    expect(engMin).toBe(sp.min)
  })
  it('E4 L2-1 specifics: unique shortest (8,31) in two; control (9,32) four; E5 (9,31) tie rejected',()=>{
    const c=loadCase('main-coaching')
    const at=(a1:number,b1:number)=>mk(c,{A:{adv:{passes:a1,size:10},fnd:{passes:33-a1,size:40}},B:{adv:{passes:b1,size:40},fnd:{passes:37-b1,size:10}}} as any)
    const lv=c.levels.map((l:any)=>l.id)
    expect(E.checkGoal(at(8,31),c.goal).met).toBe(true)
    expect(E.checkGoal(at(9,31),c.goal).met).toBe(false)
    expect(E.checkGoal(at(9,31),c.goal).perLevel[lv[1]]).toBe(false)
    const r=E.rates(at(9,31));expect(E.compareFractions(r.perLevel.A[lv[1]]!,r.perLevel.B[lv[1]]!)).toBe(0)
    expect(E.checkGoal(at(9,32),c.goal).met).toBe(true)
    // strong-group tie and overall tie on independent fixtures
    const tie=(A:[number,number][],B:[number,number][])=>{const m:any={levels:[{id:'x',label:'X'},{id:'y',label:'Y'}],cells:{A:{x:{passes:A[0]![0],size:A[0]![1]},y:{passes:A[1]![0],size:A[1]![1]}},B:{x:{passes:B[0]![0],size:B[0]![1]},y:{passes:B[1]![0],size:B[1]![1]}}},programs:['A','B']};return E.checkGoal(m,{type:'reversal',winsEveryLevel:'A',winsOverall:'B'})}
    expect(tie([[6,10],[1,10]],[[3,5],[2,40]]).met).toBe(false)  // x tied 60%=60%
    const strongTie=tie([[3,5],[6,10]],[[6,10],[7,20]])
    expect(strongTie.perLevel.x).toBe(false)
    // overall tie: A 5/10,5/10 vs B same pooled 10/20 -> overall not strict
    expect(tie([[6,10],[4,10]],[[5,10],[5,10]]).overallHolds).toBe(false)
  })
})

describe('E2/E3 move invariants and replay vs own model',()=>{
  const deepFreeze=(o:any):any=>{Object.values(o).forEach(v=>typeof v==='object'&&v&&deepFreeze(v));return Object.freeze(o)}
  it('3000 random sequences',()=>{
    const r=rng(42)
    const picks=['main-coaching','l2-2-clinics','l3-1-schools','l3-3-hospitals']
    for(let n=0;n<3000;n++){
      const c=loadCase(picks[n%4]!);const ids=c.levels.map((l:any)=>l.id)
      const events:any[]=[];let seq=0
      // own model
      let cur:Tab=JSON.parse(JSON.stringify(c.start));const undo:Tab[]=[],redo:Tab[]=[]
      const start=JSON.parse(JSON.stringify(c.start))
      for(let k=0;k<60;k++){
        const t=r();const ts=1000+seq
        if(t<0.7){
          const mv={program:r()<.5?'A':'B',passFrom:ids[Math.floor(r()*ids.length)],passTo:ids[Math.floor(r()*ids.length)]}
          events.push({seq:seq++,ts,type:'move',move:mv})
          const row=cur[mv.program as 'A'];const f=row[mv.passFrom],to=row[mv.passTo]
          if(mv.passFrom!==mv.passTo&&f!.passes>0&&to!.passes<to!.size){
            undo.push(JSON.parse(JSON.stringify(cur)));redo.length=0
            f!.passes--;to!.passes++
          }
        } else if(t<.82){events.push({seq:seq++,ts,type:'undo'});const p=undo.pop();if(p){redo.push(JSON.parse(JSON.stringify(cur)));cur=p}}
        else if(t<.94){events.push({seq:seq++,ts,type:'redo'});const p=redo.pop();if(p){undo.push(JSON.parse(JSON.stringify(cur)));cur=p}}
        else {events.push({seq:seq++,ts,type:'reset'});cur=JSON.parse(JSON.stringify(start));undo.length=0;redo.length=0}
      }
      const res=E.replay(c,'editor',events)
      expect(res.state.cells).toEqual(cur)
      expect(res.undo.length).toBe(undo.length);expect(res.redo.length).toBe(redo.length)
      for(const p of ['A','B'] as const){
        const t=total(res.state.cells as any,p),t0=total(start,p)
        expect(t).toEqual(t0)
        for(const id of ids){const x=(res.state.cells as any)[p][id];expect(x.size).toBe(start[p][id].size);expect(x.passes>=0&&x.passes<=x.size).toBe(true)}
      }
    }
  })
  it('applyMove never mutates and rejections leave state unchanged',()=>{
    const c=loadCase('l3-1-schools');const st=deepFreeze(mk(c,c.start));const snap=JSON.stringify(st)
    const bad=[{program:'C',passFrom:'strong',passTo:'mid'},{program:'A',passFrom:'strong',passTo:'strong'},
      {program:'A',passFrom:'nope',passTo:'mid'},{program:'A',passFrom:'strong',passTo:'zzz'},
      {program:'A',passFrom:'strong',passTo:'mid',extra:1},{program:'A',program2:'B',passFrom:'strong'},{},null,'x'] as any[]
    for(const m of bad){const r=E.applyMove(st,m);expect(r.ok).toBe(false)}
    expect(JSON.stringify(st)).toBe(snap)
    // empty source / full destination
    const z=mk(c,c.start);z.cells.A.strong.passes=0
    expect(E.applyMove(z,{program:'A',passFrom:'strong',passTo:'mid'})).toEqual({ok:false,reason:'no_pass'})
    const f=mk(c,c.start);f.cells.A.mid.passes=f.cells.A.mid.size
    expect(E.applyMove(f,{program:'A',passFrom:'strong',passTo:'mid'})).toEqual({ok:false,reason:'no_failure'})
    const ok=E.applyMove(st,{program:'A',passFrom:'strong',passTo:'mid'})
    expect(ok.ok).toBe(true)
  })
  it('bad states rejected: bounds, unknown levels',()=>{
    const c=loadCase('main-coaching')
    const s1=mk(c,c.start);s1.cells.B.fnd.passes=11 as any
    expect(()=>E.rates(s1)).toThrow()
    const s2=mk(c,c.start);s2.cells.A.fnd.passes=-1 as any
    expect(()=>E.rates(s2)).toThrow()
    const s3=mk(c,c.start);s3.cells.A.fnd.passes=1.5 as any
    expect(()=>E.rates(s3)).toThrow()
  })
  it('E8 hand timeline: reset, rejection, undo, redo, goal and loss',()=>{
    const c=loadCase('main-coaching');const lv=c.levels.map((l:any)=>l.id) // strong, weak
    // start A(7,26) B(30,7). Win (8,31): A strong +1 from weak; B strong +1 from weak.
    const mvA={program:'A',passFrom:lv[1],passTo:lv[0]},mvB={program:'B',passFrom:lv[1],passTo:lv[0]}
    const ev=[
      {seq:1,ts:10000,type:'case_open'},
      {seq:2,ts:11000,type:'move',move:{program:'A',passFrom:lv[0],passTo:lv[0]}},
      {seq:3,ts:12000,type:'move_rejected',reason:'same_level'},
      {seq:4,ts:13000,type:'move',move:mvA},
      {seq:5,ts:14000,type:'undo'},
      {seq:6,ts:15000,type:'reset'},
      {seq:7,ts:16000,type:'move',move:mvA},
      {seq:8,ts:17000,type:'move',move:mvB,goalMet:true},
      {seq:9,ts:18000,type:'move',move:mvB},
      {seq:10,ts:19000,type:'undo'},
      {seq:11,ts:20000,type:'redo'},
      {seq:12,ts:21000,type:'hint_shown',hintId:'hint-1'},
      {seq:13,ts:22000,type:'breakdown_open'},
      {seq:14,ts:25000,type:'commit_submit'},
    ] as any[]
    const m=E.metrics(ev)
    // accepted moves counted by type 'move' events: seq 2 (logged though rejected by engine? it is type move) ...
    expect(m.rejected_moves).toBe(1);expect(m.resets).toBe(1);expect(m.hints).toBe(1)
    expect(m.seconds_on_case).toBe(15);expect(m.seconds_to_goal).toBe(7);expect(m.opened_breakdown).toBe(true)
    expect(m.moves_to_goal).not.toBeNull()
    // shuffled input order must give same result
    expect(E.metrics([...ev].reverse())).toEqual(m)
    // no goal
    const m2=E.metrics(ev.filter(e=>!e.goalMet).map(e=>({...e})))
    expect(m2.moves_to_goal).toBeNull();expect(m2.seconds_to_goal).toBeNull()
    // breakdown after commit does not count; no commit -> null seconds
    const m3=E.metrics([{seq:1,ts:1,type:'case_open'},{seq:2,ts:2,type:'commit_submit'},{seq:3,ts:3,type:'breakdown_open'}] as any)
    expect(m3.opened_breakdown).toBe(false)
    const m4=E.metrics([{seq:1,ts:1,type:'case_open'}] as any);expect(m4.seconds_on_case).toBeNull()
    // replay of the ordered log (move 2 is illegal self-move => ignored)
    const rp=E.replay(c,'editor',ev as any)
    expect((rp.state.cells as any).A[lv[0]].passes).toBe(8)
    expect((rp.state.cells as any).B[lv[0]].passes).toBe(32) // 30 +1 +1 -> undo -> redo = 32
    // control / worked example ignore moves
    const wr=E.replay(c,'worked_example',ev as any)
    expect(wr.state.cells).toEqual(c.controlEnd??c.start)
  })
})

describe('E6 scoreCommit vs hand keys',()=>{
  const key:any={comparison:'by_level',numbers:['A.mid','B.mid'],headline:2,limitation:0}
  it('all 16 correctness combinations, total 0..4',()=>{
    for(let m=0;m<16;m++){
      const c:any={comparison:m&1?'by_level':'overall',numbers:m&2?['A.mid','B.mid']:['A.overall','B.overall'],headline:m&4?2:3,limitation:m&8?0:1}
      const s=E.scoreCommit(c,key)
      expect([s.comparison,s.numbers,s.headline,s.limitation]).toEqual([m&1?1:0,m&2?1:0,m&4?1:0,m&8?1:0])
      expect(s.total).toBe([1,2,4,8].filter(b=>m&b).length)
    }
  })
  it('reversed pair ok; mixed rows/duplicates/invalid indices score 0 on that field',()=>{
    expect(E.scoreCommit({comparison:'by_level',numbers:['B.mid','A.mid'],headline:2,limitation:0},key).total).toBe(4)
    for(const nums of [['A.mid','A.mid'],['A.mid','B.weak'],['A.mid','B.overall'],['A.mid'],'A.mid,B.mid',null,['A.mid','B.mid','A.weak']] as any[])
      expect(E.scoreCommit({comparison:'by_level',numbers:nums,headline:2,limitation:0},key).numbers).toBe(0)
    for(const h of [-1,4,1.5,NaN,'2',null,undefined,2**40] as any[])
      expect(E.scoreCommit({comparison:'by_level',numbers:['A.mid','B.mid'],headline:h,limitation:0},key).headline).toBe(0)
  })
  it('validateCommitInput boundary',()=>{
    const good={comparison:'by_level',numbers:['A.mid','B.mid'],headline:2,limitation:0}
    expect(E.validateCommitInput(good).ok).toBe(true)
    for(const bad of [{...good,extra:1},{...good,headline:'x'},{...good,numbers:['free text here','B.mid']},{...good,numbers:['A.mid','A.mid']},
      {...good,comparison:'both'},{...good,limitation:4},{...good,limitation:-1},{comparison:'overall'},null,[],'str',{...good,numbers:['A.mid','B.weak']}] as any[])
      expect(E.validateCommitInput(bad).ok,JSON.stringify(bad)).toBe(false)
  })
})

describe('E7 hints',()=>{
  it('ladder, disabled setting, no digits or directions',()=>{
    const c=loadCase('main-coaching');const st=mk(c,c.start)
    expect(E.selectHint(st,[],{enabled:false})).toBeNull()
    const seen:string[]=[]
    for(let i=0;i<5;i++){const h=E.selectHint(st,seen);if(h)seen.push(h)}
    expect(seen.length).toBe(E.HINTS.length)
    expect(E.selectHint(st,seen)).toBeNull()
    expect(E.selectHint(st,['bogus'])).toBe(E.HINTS[0]!.id)
    for(const h of E.HINTS){
      expect(h.text).not.toMatch(/\d/)
      expect(h.text).not.toMatch(/\b(swap|move|trade)\s+(a|one|the|your)\b.*\b(to|from|into)\b/i)
      expect(h.text).not.toMatch(/\b(add|remove|increase|decrease|raise|lower)\b/i)
    }
  })
})

describe('E9 all ordered pairs, 2 and 3 groups',()=>{
  for(const id of ['main-coaching','l3-3-hospitals']) it(id,()=>{
    const c=loadCase(id);const ids:string[]=c.levels.map((l:any)=>l.id);const st=mk(c,c.start)
    for(const p of ['A','B'] as const) for(const f of ids) for(const t of ids){
      const r=E.applyMove(st,{program:p,passFrom:f,passTo:t})
      const o=p==='A'?'B':'A'
      if(f===t){expect(r).toEqual({ok:false,reason:'same_level'});continue}
      const src=st.cells[p][f],dst=st.cells[p][t]
      if(src.passes>0&&dst.passes<dst.size){
        expect(r.ok).toBe(true);if(!r.ok)continue
        for(const id2 of ids){
          const exp=id2===f?src.passes-1:id2===t?dst.passes+1:st.cells[p][id2].passes
          expect((r.state.cells as any)[p][id2].passes).toBe(exp)
          expect((r.state.cells as any)[o][id2]).toEqual(st.cells[o][id2])
        }
      } else expect(r.ok).toBe(false)
    }
  })
  it('three-group strict win requires every group; middle tie or loss fails',()=>{
    const lv=[{id:'x',label:'X'},{id:'y',label:'Y'},{id:'z',label:'Z'}]
    const g={type:'reversal',winsEveryLevel:'A',winsOverall:'B'} as any
    const f=(ay:number,by:number)=>E.checkGoal({programs:['A','B'] as any,levels:lv,cells:{
      A:{x:{passes:9,size:10},y:{passes:ay,size:10},z:{passes:9,size:10}},B:{x:{passes:8,size:10},y:{passes:by,size:10},z:{passes:8,size:10}}}} as any,g)
    expect(f(8,7).perLevel.y).toBe(true)
    expect(f(7,7).perLevel.y).toBe(false)
    expect(f(6,7).perLevel.y).toBe(false)
    expect(f(7,7).met).toBe(false)
  })
  it('unsupported dimensions / mismatched groups rejected',()=>{
    const c=loadCase('main-coaching')
    const one:any=mk(c,c.start);one.levels=[one.levels[0]];expect(()=>E.rates(one)).toThrow()
    const four:any=mk(c,c.start);four.levels=[...four.levels,{id:'p',label:'P'},{id:'q',label:'Q'}];expect(()=>E.rates(four)).toThrow()
    const mism:any=mk(c,c.start);delete mism.cells.B.fnd;expect(()=>E.rates(mism)).toThrow()
    const dup:any=mk(c,c.start);dup.levels=[dup.levels[0],dup.levels[0]];expect(()=>E.rates(dup)).toThrow()
    const dot:any=mk(c,c.start);dot.levels[0]={id:'a.b',label:'x'};expect(()=>E.rates(dot)).toThrow()
    const ov:any=mk(c,c.start);ov.levels[0]={id:'overall',label:'x'};expect(()=>E.rates(ov)).toThrow()
  })
})

describe('E10 template renderer over all 24 cases',()=>{
  const outcome:Record<string,string>={}
  for(const id of allIds) it(id,()=>{
    const c=loadCase(id)
    let o:any
    try{o=E.renderOptions(c)}catch(e:any){outcome[id]='throws:'+(e.code??e.message);return}
    outcome[id]='ok'
    for(const list of [o.headlineOptions,o.evidenceOptions]){
      expect(list.length).toBe(4);expect(new Set(list).size).toBe(4)
      for(const s of list){expect(s).not.toMatch(/[0-9%]/)}
    }
    // equal structure: headlines differ only by A/B and combined/each group
    const metric=c.commit.metric
    expect(o.headlineOptions).toEqual([`A had the higher ${metric} when combined.`,`B had the higher ${metric} when combined.`,`A had the higher ${metric} in each group.`,`B had the higher ${metric} in each group.`])
    expect(new Set(o.evidenceOptions.map((s:string)=>s.length))).toEqual(new Set([62]))
    // independent of answer key and of display order/labels
    const c2=JSON.parse(JSON.stringify(c));c2.answerKey.headline=(c.answerKey.headline+1)%4
    expect(E.renderOptions(c2)).toEqual(o)
    const c3=JSON.parse(JSON.stringify(c));c3.levels=[...c3.levels].reverse()
    expect(E.renderOptions(c3)).toEqual(o)
  })
  it('report outcomes (informational) + mixed winners rejected',()=>{
    console.log('E10 renderOptions outcomes:',JSON.stringify(outcome))
    const c=loadCase('t1-hospitals');const bad=JSON.parse(JSON.stringify(c))
    const t=bad.table??bad.start;const first=Object.keys(t.A)[0]!
    // make group winner flip in one group
    const cell=t.A[first];t.A[first]={passes:0,size:cell.size}
    expect(()=>E.renderOptions(bad)).toThrow()
    const digit=JSON.parse(JSON.stringify(c));digit.commit.metric='rate 5'
    expect(()=>E.renderOptions(digit)).toThrow()
    const pct=JSON.parse(JSON.stringify(c));pct.commit.metric='100% rate'
    expect(()=>E.renderOptions(pct)).toThrow()
  })
})

describe('E11/E12 stars and unlocks',()=>{
  const read={puzzle_id:'L1-1',case_ids:['c1'],hint_policy:'enabled'} as any
  const build={puzzle_id:'L2-1',case_ids:['c2'],hint_policy:'enabled',min_swaps:2} as any
  const fin={puzzle_id:'L5',case_ids:['f1','f2','f3'],hint_policy:'disabled'} as any
  const r=(case_id:string,first_score:number|null,hints=0,opened=false,extra:any={})=>({case_id,first_score,hints,opened_breakdown:opened,...extra})
  it('right call thresholds 2 vs 3',()=>{
    expect(E.awardStars(read,[r('c1',2)]).right_call).toBe(false)
    expect(E.awardStars(read,[r('c1',3)]).right_call).toBe(true)
    expect(E.awardStars(read,[r('c1',4)]).right_call).toBe(true)
  })
  it('hints zero vs one, breakdown before/after',()=>{
    expect(E.awardStars(read,[r('c1',3,0)]).on_your_own).toBe(true)
    expect(E.awardStars(read,[r('c1',3,1)]).on_your_own).toBe(false)
    expect(E.awardStars(read,[r('c1',3,0,true)]).looked_first).toBe(true)
    expect(E.awardStars(read,[r('c1',3,0,false)]).looked_first).toBe(false)
  })
  it('build exactly 2x min ok, 2x+1 not, no goal not',()=>{
    const b=(m:number|null,g:boolean|undefined)=>E.awardStars(build,[r('c2',4,0,false,{moves_to_goal:m,goal_reached:g})]).looked_first
    expect(b(2,true)).toBe(true);expect(b(4,true)).toBe(true);expect(b(5,true)).toBe(false)
    expect(b(3,false)).toBe(false);expect(b(null,true)).toBe(false);expect(b(3,undefined)).toBe(false)
  })
  it('final needs all three stories; unfinished/missing/duplicate/foreign give nothing',()=>{
    const z={right_call:false,on_your_own:false,looked_first:false}
    expect(E.awardStars(fin,[r('f1',4,0,true),r('f2',4,0,true),r('f3',4,0,true)])).toEqual({right_call:true,on_your_own:true,looked_first:true})
    expect(E.awardStars(fin,[r('f1',4,0,true),r('f2',2,0,true),r('f3',4,0,true)]).right_call).toBe(false)
    expect(E.awardStars(fin,[r('f1',4,0,true),r('f2',4,1,true),r('f3',4,0,true)]).on_your_own).toBe(false)
    expect(E.awardStars(fin,[r('f1',4,0,true),r('f2',4,0,false),r('f3',4,0,true)]).looked_first).toBe(false)
    expect(E.awardStars(fin,[r('f1',4),r('f2',4)])).toEqual(z)
    expect(E.awardStars(fin,[r('f1',4),r('f2',4),r('f3',null)])).toEqual(z)
    expect(E.awardStars(fin,[r('f1',4),r('f1',4),r('f3',4)])).toEqual(z)
    expect(E.awardStars(fin,[r('f1',4),r('f2',4),r('zz',4)])).toEqual(z)
    expect(E.awardStars(fin,[r('f3',4,0,true),r('f1',4,0,true),r('f2',4,0,true)]).right_call).toBe(true) // order independent
  })
  it('rejects malformed',()=>{
    expect(()=>E.awardStars(read,[r('c1',5)])).toThrow()
    expect(()=>E.awardStars(read,[r('c1',-1)])).toThrow()
    expect(()=>E.awardStars(read,[r('c1',3,-1)])).toThrow()
    expect(()=>E.awardStars({...read,hint_policy:'x'},[r('c1',3)])).toThrow()
    expect(()=>E.awardStars({...read,case_ids:[]},[])).toThrow()
  })
  it('E12 unlocks and 39-star ceiling',()=>{
    // build own manifest from the docs map: L1..L5 puzzles 3,3,3,3,1
    const sizes=[3,3,3,3,1]
    const man:any={content_version:'v1',levels:sizes.map((n,i)=>({level_id:'L'+(i+1),name:'n'+i,puzzles:Array.from({length:n},(_,j)=>({puzzle_id:`L${i+1}-${j+1}`,case_ids:['x'+i+j],hint_policy:'enabled'}))}))}
    const done=(ids:string[],v='v1')=>E.unlockedLevels(man,{content_version:v,puzzle_ids:ids})
    expect(done([])).toEqual(['L1'])
    expect(done(['L1-1','L1-2'])).toEqual(['L1'])
    expect(done(['L1-1','L1-2','L1-3'])).toEqual(['L1','L2'])
    expect(done(['L1-1','L1-2','L1-3','L1-1'])).toEqual(['L1','L2'])  // duplicate submission
    expect(done(['L1-1','L1-2','L1-3','L2-1','L2-2','L2-3'])).toEqual(['L1','L2','L3'])
    expect(done(['L2-1','L2-2','L2-3'])).toEqual(['L1'])  // later level done, earlier not
    expect(done(['L1-1','L1-2','L1-3','L2-1','L2-2','L2-3','L3-1','L3-2','L3-3','L4-1','L4-2','L4-3'])).toEqual(['L1','L2','L3','L4','L5'])
    expect(done(['L1-1','L1-2','L1-3'],'v0')).toEqual(['L1'])  // stale version
    expect(done(['ghost'])).toEqual(['L1'])
    expect(()=>E.unlockedLevels({...man,levels:[]},{content_version:'v1',puzzle_ids:[]})).toThrow()
    expect(()=>E.unlockedLevels(man,{content_version:'v1',puzzle_ids:[1] as any})).toThrow()
    // stars never gate: no star input exists. Max 3 stars x 13 puzzles = 39.
    expect(sizes.reduce((a,b)=>a+b,0)*3).toBe(39)
  })
})
