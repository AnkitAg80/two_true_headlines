// Isolated file: a passing result here pollutes Object.prototype in the worker.
import {describe,expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import * as E from '../../engine/src/index'
describe('E3 inherited-property level ids',()=>{
  it('applyMove rejects prototype keys as level ids and never pollutes Object.prototype',()=>{
    const c=JSON.parse(readFileSync(new URL('../../content/cases/l3-1-schools.json',import.meta.url),'utf8'))
    const st={programs:['A','B'],levels:c.levels,cells:c.start} as any
    const res:boolean[]=[]
    for(const f of ['__proto__','constructor','toString','hasOwnProperty'])
      res.push((E.applyMove(st,{program:'A',passFrom:f,passTo:'mid'}) as any).ok,(E.applyMove(st,{program:'A',passFrom:'strong',passTo:f}) as any).ok)
    const polluted=({} as any).passes
    expect({res,polluted}).toEqual({res:res.map(()=>false),polluted:undefined})
  })
})
