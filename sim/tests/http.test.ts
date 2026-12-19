import {it,expect} from 'vitest'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {crc32,deflateRawSync} from 'node:zlib'
import {fixtures} from './fixtures.js'
import {simulate,schedule} from '../src/run.js'
import {client} from '../src/client.js'
import {readExport,report} from '../src/report.js'
import {bots,type Move} from '../src/strategy.js'

// Minimal stored + compressed ZIP fixtures, independent of the server implementation.
function archive(csvs:Record<string,string>) {
  const local:Buffer[]=[],central:Buffer[]=[]
  for(const [name,csv] of Object.entries(csvs)) {
    const raw=Buffer.from(csv), method=local.length?8:0
    const packed=method?deflateRawSync(raw):raw
    const header=Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50)
    header.writeUInt16LE(20,4)
    header.writeUInt16LE(method,8)
    header.writeUInt32LE(crc32(raw),14)
    header.writeUInt32LE(packed.length,18)
    header.writeUInt32LE(raw.length,22)
    header.writeUInt16LE(name.length,26)
    const dir=Buffer.alloc(46)
    dir.writeUInt32LE(0x02014b50)
    header.copy(dir,6,4)
    dir.writeUInt32LE(Buffer.concat(local).length,42)
    local.push(header,Buffer.from(name),packed)
    central.push(dir,Buffer.from(name))
  }
  const end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(2,8)
  end.writeUInt16LE(2,10)
  end.writeUInt32LE(Buffer.concat(central).length,12)
  end.writeUInt32LE(Buffer.concat(local).length,16)
  return Buffer.concat([...local,...central,end])
}

it('exercises assignment, both arms, server receipts, delayed resume and paired export via loopback',async()=>{
  const blocks=bots.map(bot=>({bot,seed:0}))
  const codes=Array.from({length:blocks.length*4},(_,i)=>'fixture'+i)
  let released=false
  const deadline='2026-12-22T00:00:00Z'
  const sessions=codes.map((id,i)=>{
    const a=[15,16,17], b=[18,19,20]
    return {session_id:id,condition:i%4<2?'editor':'worked_example',form_order:i%2?'B_A':'A_B',moves:0,
      seq:0,step:0,opened:false,t:structuredClone(fixtures[3]!.table),
      path:[...(i%2?b:a),3,0,9,10,...(i%2?a:b),21,22,23]}
  })
  const csv=['session_id,phase,case_id,is_reversal,is_overall_correct,is_mediator,false_alarm,score_comparison,score_numbers,score_headline,score_limitation,total,moves_to_goal']
  const requests=new Set<string>()
  const errors:unknown[]=[]
  const server=createServer(async(req,res)=>{
    try {
      let buf=''
      for await(const chunk of req) buf+=chunk
      const body=JSON.parse(buf||'{}')
      const send=(out:unknown)=>res.end(JSON.stringify(out))
      if(req.url==='/api/export.zip') {
        expect(req.headers.authorization).toBe('Bearer isolated')
        const enrollment=['session_id,form_order,condition,status,accepted_count',...sessions.map(s=>[s.session_id,s.form_order,s.condition,'complete',s.step].join(','))]
        return res.end(archive({'export.csv':csv.join('\n'),'enrollment.csv':enrollment.join('\r\n')}))
      }
      const id=body.participant_code??req.headers.cookie?.split('=')[1]
      const s=sessions.find(x=>x.session_id===id)!
      if(req.url==='/api/sessions'){
        expect(body.consent_accepted).toBe(true)
        res.setHeader('Set-Cookie','study='+id+'; HttpOnly')
        return send({session_id:id,condition:s.condition,form_order:s.form_order})
      }
      const i=s.path[s.step]!, phase=s.step<3?'pre':s.step<7?'practice':s.step<10?'post':'delayed'
      const case_id='case-'+i
      if(req.url==='/api/sessions/'+id+'/next') {
        if(s.step===10&&!released) return send({status:'waiting',available_at:deadline})
        return send({status:s.step===13?'complete':'active',case_id,phase,last_seq:s.seq})
      }
      const f=fixtures[i]!
      if(req.url==='/api/cases/'+case_id) {
        expect(s.opened).toBe(true)
        const cells=structuredClone(f.table)
        if(f.build&&s.condition==='worked_example') {
          cells.A.adv!.passes=9;cells.A.fnd!.passes=24
          cells.B.adv!.passes=32;cells.B.fnd!.passes=5
        }
        const {headlineOptions,evidenceOptions,...commit}=f.v.commit
        const choice=(o:{label:string;token:string})=>({text:o.label,token:o.token})
        return send({public:{...f.v,commit,kind:f.build?'build':'test'},state:{cells:f.table},
          options:{headline:headlineOptions.map(choice),limitation:evidenceOptions.map(choice)},
          worked_example:f.build&&s.condition==='worked_example'?{controlEnd:cells}:undefined,last_seq:s.seq})
      }
      expect(body).toMatchObject({phase,case_id,expected_seq:s.seq})
      expect(requests.has(body.request_id)).toBe(false)
      requests.add(body.request_id)
      if(req.url==='/api/events') {
        for(const action of body.actions) {
          if(action.type==='case_open') s.opened=true
          if(action.type==='move'){
            expect(s.condition).toBe('editor')
            const m:Move=action
            s.moves++
            s.t[m.program][m.passFrom]!.passes--
            s.t[m.program][m.passTo]!.passes++
          }
          s.seq++
        }
        return send({last_seq:s.seq,state:{cells:s.t}})
      }
      expect(req.url).toBe('/api/responses')
      const points=Object.entries(f.expected).map(([field,expected])=>Number(String(body.commit[field])===String(expected)))
      const overall=[16,19,22].includes(i)
      const alarm=overall&&(body.commit.comparison==='by_level'||body.commit.headline!==f.expected.headline)
      csv.push([id,phase,case_id,+[15,18,21].includes(i),+overall,+(i===23),+alarm,...points,
        points.reduce((n,v)=>n+v,0),f.build&&s.moves?s.moves:''].join(','))
      s.step++;s.opened=false
      return send({last_seq:++s.seq})
    } catch(err){errors.push(err);res.writeHead(400);res.end()}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const addr=server.address()
    if(!addr||typeof addr==='string') throw Error('Bad port')
    const summary=await simulate({base:'http://127.0.0.1:'+addr.port,codes,adminToken:'isolated',consentVersion:'test',
      advanceTo(at){expect(at).toBe(Date.parse(deadline));released=true}},blocks)
    expect(summary).toContain(codes.length+' completed paths')
    for(const bot of bots) for(const arm of ['editor','worked_example'])
      expect(summary).toContain('| '+bot+' / '+arm+' |')
    expect(summary).not.toContain('BUG — expert')
    expect(summary).toContain('BUG — fitted-r4')
    expect(csv).toHaveLength(1+13*codes.length)
  } finally {
    server.closeAllConnections()
    server.close()
    expect(errors).toEqual([])
  }
},30000)
it('schedules 1000 distinct seeds per arm, refuses remote targets, rejects incomplete data',()=>{
  const r=schedule().filter(x=>x.bot==='random')
  expect(new Set(r.flatMap(x=>[x.seed,x.seed+1])).size).toBe(1000)
  expect(()=>client('https://example.org')).toThrow('loopback')
  expect(()=>readExport(Buffer.alloc(4))).toThrow()
  expect(()=>report([],[{session_id:'ghost'}],[])).toThrow()
})
