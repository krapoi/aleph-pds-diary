import test from 'node:test'
import assert from 'node:assert/strict'
import {summarize,kst} from './src/stats.mjs'
test('KST midnight',()=>assert.equal(kst(new Date('2026-12-13T15:00Z')),'2026-12-14T00:00'))
test('deleted, late, blocked and totals',()=>{
 const tasks=[{id:'a',due:'2026-12-12',minutes:20,done:true},{id:'b',due:'2026-12-13',minutes:10,done:false},{id:'c',deleted:true}]
 const logs=['a','a','c'].map(task=>({task,reason:'대기',minutes:18}))
 const s=summarize(tasks,logs,'2026-12-14')
 assert.deepEqual([s.planned.length,s.completed.length,s.late.length,s.blocked.length,s.expected,s.actual,s.difference],[2,1,1,1,30,36,6])
 assert.equal(summarize([],[],'').difference,0)
})
