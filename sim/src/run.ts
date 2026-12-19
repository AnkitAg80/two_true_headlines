import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {enroll} from './client.js'
import {bots,type Bot} from './strategy.js'
import {readExport,report,type Trial} from './report.js'

export interface Simulation {
  base:string
  codes:string[]
  consentVersion:string
  adminToken:string
  // A test server can supply its own clock. No clock-changing HTTP route.
  advanceTo:(instant:number)=>Promise<void>|void
}
export function schedule(seeds=1000) {
  if(!Number.isSafeInteger(seeds)||seeds<2||seeds%2) throw Error('Use an even seed count')
  const blocks:{bot:Bot;seed:number}[]=[]
  for(const bot of bots) {
    const n=bot==='random'?seeds:bot==='random-swapper'?100:
      ['longest','shortest','fixed-slot'].includes(bot)?50:2
    for(let i=0;i<n;i+=2) blocks.push({bot,seed:i})
  }
  return blocks
}
export async function simulate(config:Simulation,blocks=schedule()) {
  const {base,codes,adminToken,consentVersion}=config
  if(!adminToken||!consentVersion||codes.length!==4*blocks.length||
      codes.some(x=>!x)||new Set(codes).size!==codes.length) throw Error('Expected '+4*blocks.length+' unique isolated invitations and admin credentials')
  const trials:Trial[]=[]
  let release=0
  for(const [i,block] of blocks.entries()) {
    const players=[]
    for(const code of codes.slice(4*i,4*i+4)) players.push(await enroll(base,code,consentVersion))
    if(new Set(players.map(p=>p.condition+p.form_order)).size!==4)
      throw Error('Unbalanced assignment block. Use a clean isolated server.')
    await Promise.all(players.map(async p=>{
      const seed=block.seed+Number(p.form_order==='B_A')
      trials.push({bot:block.bot,seed,session_id:p.session_id,condition:p.condition,form_order:p.form_order})
      const at=await p.play(block.bot,seed,false)
      if(!at || !Number.isFinite(Date.parse(at))) throw Error('Missing delayed gate')
      release=Math.max(release,Date.parse(at))
    }))
  }
  await config.advanceTo(release)
  for(let i=0;i<trials.length;i+=4) {
    await Promise.all(trials.slice(i,i+4).map(async(t,j)=>{
      const p=await enroll(base,codes[i+j]!,consentVersion)
      if(p.session_id!==t.session_id) throw Error('Resume changed session')
      await p.play(t.bot,t.seed,true)
    }))
  }
  const res=await fetch(new URL('/api/export.zip',base),{redirect:'error',headers:{Authorization:'Bearer '+adminToken}})
  if(!res.ok) throw Error('Admin export failed '+res.status)
  const {sessions,rows}=readExport(Buffer.from(await res.arrayBuffer()))
  return report(trials,sessions,rows)
}

async function start(count:number):Promise<Simulation & {close:()=>Promise<void>}> {
  const path=process.env.SIM_HARNESS
  if(path) {
    const factory=await import(pathToFileURL(path).href) as {start:typeof start}
    return factory.start(count)
  }
  const {SIM_URL,SIM_CODES_FILE,SIM_ADMIN_TOKEN,SIM_CONSENT_VERSION}=process.env
  if(!SIM_URL||!SIM_CODES_FILE||!SIM_ADMIN_TOKEN||!SIM_CONSENT_VERSION)
    throw Error('Supply SIM_HARNESS or isolated SIM_URL, SIM_ADMIN_TOKEN, SIM_CONSENT_VERSION and SIM_CODES_FILE ('+count+' codes)')
  return {
    base:SIM_URL,codes:(await readFile(SIM_CODES_FILE,'utf8')).trim().split(/\r?\n/),
    adminToken:SIM_ADMIN_TOKEN,consentVersion:SIM_CONSENT_VERSION,
    async advanceTo(at){
      console.log('Waiting for the isolated server delayed gate until '+new Date(at).toISOString())
      await wait(Math.max(0,at-Date.now()+1000))
    },
    async close(){}
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  const server=await start(schedule().length*4)
  try {
    const result=await simulate(server)
    const dir=new URL('../results/',import.meta.url)
    await mkdir(dir,{recursive:true})
    await writeFile(new URL('strategy_bots.md',dir),result)
    console.log('Wrote sim/results/strategy_bots.md')
  } finally {
    await server.close()
  }
}

