import { randomUUID } from 'node:crypto'
import { answers, plan, random, type Bot, type Move, type Table, type View } from './strategy.js'

type Phase = 'pre'|'practice'|'post'|'delayed'
type Next = {status:string; phase:Phase; case_id:string; last_seq:number; available_at?:string}
type Choice = {token:string;text:string}
type Projection = {
  public:Omit<View,'commit'> & {kind:string;commit:Pick<View['commit'],'question'|'claimToEvaluate'>}
  state:{cells:Table}
  options:{headline:Choice[];limitation:Choice[]}
  worked_example?:{controlEnd:Table}
  last_seq:number
}
type Session = {session_id:string; condition:'editor'|'worked_example'; form_order:'A_B'|'B_A'}
type Receipt = {last_seq:number; state?:{cells:Table}}
type Action = {type:'case_open'|'breakdown_open'}|({type:'move'} & Move)

export function client(base: string) {
  const origin=new URL(base).origin
  if (!['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname)) throw Error('Use isolated loopback simulation only')
  let cookie=''
  return async function request<T>(path:string, body?:unknown):Promise<T> {
    const res=await fetch(origin+'/api/'+path,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},
      body:body?JSON.stringify(body):undefined
    })
    if (!res.ok) {
      await res.body?.cancel()
      throw Error(path.split('/')[0]+' returned HTTP '+res.status)
    }
    const set=res.headers.getSetCookie()
    if (set.length) cookie=set.map(x=>x.split(';')[0]).join('; ')
    return await res.json() as T
  }
}

export async function enroll(base:string,code:string,version:string) {
  const request=client(base)
  const session=await request<Session>('sessions',{participant_code:code,consent_version:version,consent_accepted:true})
  const next=()=>request<Next>('sessions/'+encodeURIComponent(session.session_id)+'/next')
  async function play(bot:Bot,seed:number,delayed:boolean) {
    const phases:Phase[]=delayed?['delayed','delayed','delayed']:
      ['pre','pre','pre','practice','practice','practice','practice','post','post','post']
    const seen=new Set<string>()
    for (const [i,phase] of phases.entries()) {
      const n=await next()
      if (n.status!=='active'||n.phase!==phase||!n.case_id||seen.has(n.case_id))
        throw Error('Unexpected step '+i+' '+n.status+' '+n.phase)
      const case_id=n.case_id
      seen.add(case_id)
      let seq=n.last_seq
      async function write(path:string,data:object) {
        const receipt=await request<Receipt>(path,{phase,case_id,expected_seq:seq,request_id:randomUUID(),...data})
        if (!(receipt.last_seq>seq)) throw Error('Non-advancing sequence')
        seq=receipt.last_seq
        return receipt
      }
      const events=(actions:Action[])=>write('events',{actions})
      await events([{type:'case_open'}])
      const p=await request<Projection>('cases/'+encodeURIComponent(case_id))
      if (seq!==p.last_seq) throw Error('Stale case projection')
      const choice=({token,text}:Choice)=>({token,label:text})
      const v={...p.public,commit:{...p.public.commit,headlineOptions:p.options.headline.map(choice),
        evidenceOptions:p.options.limitation.map(choice)}}
      const draw=random(seed*32+(delayed?16:0)+i)
      let t=p.state.cells
      if (!t) throw Error('Missing table')
      if (v.kind==='build') {
        if (session.condition==='worked_example') {
          if (!p.worked_example) throw Error('Worked endpoint missing')
          t=p.worked_example.controlEnd
        } else {
          const result=plan(t,random(seed),bot==='random-swapper')
          for (let j=0;j<result.moves.length;j+=16) {
            const moves=result.moves.slice(j,j+16)
            const receipt=await events(moves.map(m=>({type:'move',...m})))
            if (!receipt.state) throw Error('Build state missing')
            t=receipt.state.cells
          }
        }
      } else if (['expert','always-splitter','greedy-planner','random-swapper'].includes(bot)) {
        await events([{type:'breakdown_open'}])
        t=(await request<Projection>('cases/'+encodeURIComponent(case_id))).state.cells // group rows are withheld until the open is logged (N1)
      }
      await write('responses',{commit:answers(bot,v,t,draw)})
    }
    const end=await next()
    if (end.status!==(delayed?'complete':'waiting')) throw Error('Unexpected terminal state '+end.status)
    return end.available_at
  }
  return {...session,play}
}
