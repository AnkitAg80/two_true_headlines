import { describe,expect,it } from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import { answers,bots,goal,plan,random,type Table } from '../src/strategy.js'
import { fixtures } from './fixtures.js'
describe('public inputs only',()=>{
  it('agrees with the shipped cases using the JSON prompts and table labels',()=>{
    const dir=new URL('../../content/cases/',import.meta.url)
    const files=readdirSync(dir).filter(f=>f.endsWith('.json'))
    expect(files).toHaveLength(24)
    for(const file of files){
      const c=JSON.parse(readFileSync(new URL(file,dir),'utf8'))
      const ref=fixtures.find(f=>f.v.commit.question===c.commit.question &&
        f.v.story.draftHeadline===c.story.draftHeadline)
      if(!ref) throw Error('No matching manuscript story '+file)
      const v={story:c.story,programs:c.programs,levels:c.levels,
        commit:{...ref.v.commit,question:c.commit.question,claimToEvaluate:c.commit.claimToEvaluate}}
      const t=c.kind==='build'?plan(c.start,random(1)).table:c.table
      const result=answers('expert',v,t,random(1))
      expect(result,file).toEqual(ref.expected)
      expect({...result,headline:Number(result.headline.slice(7)),limitation:Number(result.limitation.slice(7))-4},file)
        .toEqual(c.answerKey)
    }
  })
  it('matches all 24 manuscript keys through shuffled tokens',()=>{
    expect(fixtures).toHaveLength(24)
    for (const [i,{v,table,build,expected}] of fixtures.entries()) {
      const t=build?plan(table,random(i)).table:table
      expect(answers('expert',v,t,random(i)),String(i)).toEqual(expected)
      for(const bot of bots) {
        const result=answers(bot,v,t,random(i))
        expect(v.commit.headlineOptions.map(o=>o.token)).toContain(result.headline)
        expect(v.commit.evidenceOptions.map(o=>o.token)).toContain(result.limitation)
      }
    }
  })
  it('predicts misconception failures and blind headline accuracy',()=>{
    const hits=(bot:typeof bots[number],indices:number[])=>indices.filter(i=>{
      const {v,table,expected}=fixtures[i]!
      return answers(bot,v,table,random(i)).headline===expected.headline
    }).length
    expect(hits('overall-truster',[15,18,21])).toBe(0)
    expect(hits('overall-truster',[16,19,22])).toBe(3)
    expect(hits('always-splitter',[16,19,22,23])).toBe(0)
    for(const bot of ['fitted-r4','fitted-r5','fitted-gap'] as const)
      expect(hits(bot,[15,17,18,20])).toBe(2)
  })
  it('preserves input and reaches strict wins on all six builds',()=>{
    for (const [i,f] of fixtures.slice(3,9).entries()) {
      const before=structuredClone(f.table)
      const result=plan(f.table,random(9))
      expect(result.moves.length).toBe([2,4,4,5,7,9][i])
      expect(f.table).toEqual(before)
      expect(goal(result.table)).toBe(true)
      for(const side of ['A','B'] as const) {
        const sum=(t:Table)=>Object.values(t[side]).reduce((n,c)=>n+c.passes,0)
        expect(sum(result.table)).toBe(sum(before))
      }
    }
  })
  it('reproduces seeded legal random walks and enforces a cap',()=>{
    const start=fixtures[3]!.table
    const walk=plan(start,random(15),true)
    expect(walk).toEqual(plan(start,random(15),true))
    expect(goal(walk.table)).toBe(true)
    expect(()=>plan(start,random(15),true,1)).toThrow('limit')
  })
  it('checks the 1000-seed null against field-specific uniform probabilities',()=>{
    const hits={comparison:0,numbers:0,headline:0,limitation:0}
    for(let seed=0;seed<1000;seed++) {
      for(const [i,f] of fixtures.slice(15).entries()) {
        const answer=answers('random',f.v,f.table,random(seed*32+i))
        for(const field of Object.keys(hits) as (keyof typeof hits)[]) {
          if(String(answer[field])===String(f.expected[field])) hits[field]++
        }
      }
    }
    expect(Math.abs(hits.comparison-4500)).toBeLessThan(200)
    expect(Math.abs(hits.numbers-3000)).toBeLessThan(200)
    expect(Math.abs(hits.headline-2250)).toBeLessThan(200)
    expect(Math.abs(hits.limitation-2250)).toBeLessThan(200)
  })
})

