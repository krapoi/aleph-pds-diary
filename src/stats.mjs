export function summarize(tasks, logs, today) {
  const active = tasks.filter(t => !t.deleted)
  const ids = new Set(active.map(t => t.id))
  const entries = logs.filter(l => ids.has(l.task))
  const blocked = new Set(entries.filter(l => l.reason.trim()).map(l => l.task))
  const expected = active.reduce((sum,t) => sum+t.minutes,0)
  const actual = entries.reduce((sum,l) => sum+l.minutes,0)
  return {
    planned:active, completed:active.filter(t=>t.done),
    late:active.filter(t=>!t.done && t.due<today),
    blocked:active.filter(t=>blocked.has(t.id)), expected, actual, difference:actual-expected
  }
}
export function kst(date=new Date()) {
  return new Date(date.getTime()+32400000).toISOString().slice(0,16)
}
