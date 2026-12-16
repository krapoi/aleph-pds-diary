import {Gate,Account,Study} from './access'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BookOpen,Plus,Download,Check,ChevronRight,Clock3} from 'lucide-react'
import {auth,listen,save,complete,empty,type Row,type Kind} from './store'
import {kst,summarize} from './stats.mjs'
import './style.css'

const priority=['높음','보통','낮음']
const modes=['계획','실행','회고']
const fields:Record<string,string>={title:'제목',start:'시작일',end:'종료일',goal:'성공 기준',minutes:'예상 시간 (분)',due:'마감일',tag:'태그',from:'시작 시각 (KST)',to:'종료 시각 (KST)',reason:'막힘 사유 (선택)',note:'회고',improve:'다음 계획에 반영할 개선점'}
const forms={plans:['title','start','end','goal','minutes'],tasks:['title','due','tag','minutes'],logs:['from','to','reason'],reviews:['note','improve']}
type Editor={kind:keyof typeof forms,old?:Row,task?:Row,source?:Row,plan?:string}
const byDate=(a:Row,b:Row)=>b.updated.localeCompare(a.updated)||a.id.localeCompare(b.id)
function App(){
 const [data,setData]=useState(empty)
 const [ready,setReady]=useState(false)
 const [error,setError]=useState('')
 const [selected,select]=useState('')
 const [mode,go]=useState(0)
 const [edit,open]=useState<Editor|null>(null)
 const [busy,lock]=useState(false)
 const [query,search]=useState('')
 const [filter,choose]=useState('전체')
 const [order,sort]=useState('마감일순')
 const [metric,inspect]=useState('계획')
 const [now,tick]=useState(kst())
 useEffect(()=>{
   const cancel=listen(d=>{setData(d);setReady(true)},(e)=>{setData(empty);setReady(false);setError('기록을 읽지 못했습니다. 다시 로그인해 주세요.');if(e?.code==='permission-denied') auth.signOut()})
   const timer=setInterval(()=>tick(kst()),30000)
   return ()=>{cancel();clearInterval(timer)}
 },[])
 const plans=[...data.plans].sort(byDate)
 const plan=plans.find(p=>p.id===selected)??plans[0]
 const tasks=data.tasks.filter(t=>t.plan===plan?.id&&!t.deleted)
 const stats=summarize(tasks,data.logs,now.slice(0,10))
 const reviews=data.reviews.filter(r=>r.plan===plan?.id).sort(byDate)
 const groups:Record<string,Row[]>={'계획':tasks,'완료':stats.completed,'지연':stats.late,'막힘':stats.blocked,'진행 중':tasks.filter(t=>!t.done)}
 const visible=(groups[filter]??tasks).filter(t=>(t.title+' '+t.tag).toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>{
   const diff=order==='우선순위순'?priority.indexOf(a.priority)-priority.indexOf(b.priority):order==='예상 시간순'?a.minutes-b.minutes:a.due.localeCompare(b.due)
   return diff||a.id.localeCompare(b.id)
 })
 const entries=(t:Row)=>data.logs.filter(l=>l.task===t.id).sort(byDate)
 async function perform(fn:()=>Promise<unknown>){
   if(busy)return
   lock(true);setError('')
   try{await fn()}catch(e){setError(e instanceof Error&&e.message.startsWith('다른 변경')?e.message:'저장 실패 · 연결과 입력값을 확인하고 다시 시도하세요.')}
   finally{lock(false)}
 }
 function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(!edit)return
   const {kind,old,task,source}=edit
   const v:Record<string,any>=Object.fromEntries(new FormData(e.currentTarget))
   for(const key of Object.keys(v))v[key]=v[key].trim()
   if(Object.keys(v).some(key=>key!=='reason'&&!v[key]))return setError('공백을 제외하고 입력해 주세요.')
   if(v.minutes)v.minutes=Number(v.minutes)
   if(kind==='plans'){
     if(v.end<v.start)return setError('종료일을 시작일 이후로 지정하세요.')
     if(source){v.review=source.id;v.improvement=source.improve}
   }else if(kind==='logs'){
     v.task=task!.id
     v.minutes=(Date.parse(v.to+':00+09:00')-Date.parse(v.from+':00+09:00'))/60000
     if(!(v.minutes>0))return setError('종료 시각은 시작 시각보다 늦어야 합니다.')
   }else{
     v.plan=edit.plan
     if(kind==='tasks'&&!old)Object.assign(v,{done:false,deleted:false})
   }
   perform(async()=>{
     const id=await save(kind,v,old)
     if(kind==='plans'){select(id);go(0)}
     if(kind==='reviews'||kind==='logs')select(edit.plan??task?.plan)
     if(kind==='tasks'){search('');choose('전체')}
     open(null)
   })
 }
 function download(){
   const url=URL.createObjectURL(new Blob([JSON.stringify({timezone:'Asia/Seoul',unit:'minutes',...data},null,2)],{type:'application/json'}))
   const link=document.createElement('a');link.href=url;link.download='harugyeol-'+now.slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const renderLogs=(task:Row)=>entries(task).map(log=>(
   <div className="line item" key={log.id}>
     <span>{log.from.replace('T',' ')} ~ {log.to.replace('T',' ')} · {log.minutes}분
       {log.reason&&' · 막힘 '+log.reason}</span>
     <button disabled={busy} onClick={()=>open({kind:'logs',old:log,task})}>실행 기록 수정</button>
   </div>
 ))
 const details=(t:Row)=><div className="item" key={t.id}>
   <div className="line"><strong>{t.title}</strong><span>{t.done?'완료':'진행 중'} · 예상 {t.minutes}분</span></div>
   {renderLogs(t)}
 </div>
 const numbers:Record<string,number>={'계획':tasks.length,'완료':stats.completed.length,'지연':stats.late.length,'막힘':stats.blocked.length,'예상':stats.expected,'실제':stats.actual,'차이':stats.difference}
 return <>
 <header><div className="line wrap"><b><BookOpen/> 하루결</b><button disabled={!ready} onClick={download}><Download/>전체 내보내기</button></div></header>
 <main className="wrap">
 <Account/>{ready&&<Study rows={data.study}/>}
 {error&&!edit&&<p role="alert">{error}</p>}
 <div className="line title"><div><small>{now.slice(0,10)} · 서울 KST</small><h1>계획과 기록</h1></div>
 <button className="primary" disabled={!ready} onClick={()=>open({kind:'plans'})}><Plus/>새 계획</button></div>
 {!ready?<section>{error?'데이터를 불러오지 못했습니다.':'서버에서 기록을 불러오는 중…'}</section>:!plan?<section><h2>첫 계획을 등록하세요</h2><p>기간과 성공 기준을 정하면 할 일과 실제 시간을 함께 기록할 수 있습니다.</p></section>:<>
 <section className="hero"><div className="line"><select aria-label="계획 선택" value={plan.id} onChange={e=>{select(e.target.value);search('');choose('전체')}}>{plans.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select><span>{stats.completed.length} / {tasks.length} 완료</span></div>
 <progress value={stats.completed.length} max={tasks.length||1}/><div className="line"><span>{plan.start} ~ {plan.end}</span><span>우선순위 {plan.priority}</span></div></section>
 <nav>{modes.map((label,i)=><button key={label} aria-pressed={mode===i} onClick={()=>go(i)}>{['Plan','Do','See'][i]} · {label}</button>)}</nav>
 {mode===0&&<section><div className="line"><h2>계획 상세</h2><button onClick={()=>open({kind:'plans',old:plan})}>계획 수정</button></div>
 <small>성공 기준</small><h3>{plan.goal}</h3><p>계획 예상 시간 {plan.minutes}분</p>{plan.improvement&&<p>이전 회고에서 반영한 점 · {plan.improvement}</p>}
 <details><summary>수정 이력 · {plan.version}개 버전</summary>{data.revisions.filter(r=>r.plan===plan.id).sort((a,b)=>a.version-b.version).map(r=><div className="item" key={r.id}><b>{r.version===1?'최초 계획':'수정 '+(r.version-1)} · {r.title}</b><p>{r.start} ~ {r.end} · {r.priority} · {r.minutes}분</p>{r.goal}{r.improvement&&<p>반영한 개선점 · {r.improvement}</p>}</div>)}</details>
 <button className="primary" onClick={()=>go(1)}>할 일 관리 <ChevronRight/></button></section>}
 {mode===1&&<section><div className="line"><h2>할 일 {visible.length}개</h2><button className="primary" onClick={()=>open({kind:'tasks',plan:plan.id})}><Plus/>할 일 추가</button></div>
 <div className="tools"><input type="search" aria-label="검색" placeholder="제목 또는 태그 검색" value={query} onChange={e=>search(e.target.value)}/>
 <select aria-label="상태 필터" value={filter} onChange={e=>choose(e.target.value)}>{['전체','진행 중','완료','지연','막힘'].map(v=><option key={v}>{v}</option>)}</select>
 <select aria-label="정렬 기준" value={order} onChange={e=>sort(e.target.value)}>{['마감일순','우선순위순','예상 시간순'].map(v=><option key={v}>{v}</option>)}</select></div>
 <small>같은 순위는 ID 오름차순 · 시간은 분 단위</small>
 {!visible.length&&<p>표시할 할 일이 없습니다.</p>}
 {visible.map(t=><article key={t.id} className="item">
 <div className="line"><h3>{t.title}</h3><button disabled={busy} onClick={()=>perform(async()=>{await complete(t);await new Promise(resolve=>setTimeout(resolve,550))})}><Check/>{t.done?'완료 취소':'완료'}</button></div>
 <p>{t.due} 마감 · {t.priority} · #{t.tag} · 예상 {t.minutes}분 · {t.done?'완료':'진행 중'}</p>
 <div className="tools"><button onClick={()=>open({kind:'logs',task:t})}><Clock3/>실행 기록</button><button onClick={()=>open({kind:'tasks',old:t,plan:t.plan})}>수정</button><button disabled={busy} onClick={()=>{if(confirm('이 할 일을 목록과 집계에서 제외할까요?'))perform(()=>save('tasks',{deleted:true},t))}}>삭제</button></div>
 {renderLogs(t)}</article>)}</section>}
 {mode===2&&<section><div className="line"><h2>기간 회고</h2><button className="primary" onClick={()=>open({kind:'reviews',plan:plan.id})}>회고 작성</button></div>
 <p>선택한 계획에 속한 할 일 기준 · 차이 = 실제 − 예상</p>
 <div className="metrics">{Object.entries(numbers).map(([name,n])=><button key={name} aria-pressed={metric===name} onClick={()=>{inspect(name);document.getElementById('basis')?.focus()}}>{name}<strong>{name==='차이'&&n>0?'+':''}{n}{groups[name]?'건':'분'}</strong></button>)}</div>
 <div id="basis" tabIndex={-1}><h3>{metric} 근거 기록</h3>{(groups[metric]??tasks).map(details)}{!(groups[metric]??tasks).length&&<p>해당 기록이 없습니다.</p>}</div>
 <h2>회고 노트</h2>{reviews.map(r=><div key={r.id} className="item"><p>{r.note}</p><strong>{r.improve}</strong>
 <div className="tools">
   <button disabled={busy} onClick={()=>open({kind:'reviews',old:r,plan:r.plan})}>회고 수정</button>
   {plans.filter(p=>p.review===r.id && p.improvement!==r.improve).map(p=>
     <button key={p.id} disabled={busy} onClick={()=>perform(()=>save('plans',{improvement:r.improve},p))}>
       ‘{p.title}’에 수정한 개선점 반영
     </button>)}
 </div>
 <p><button onClick={()=>open({kind:'plans',source:r})}>개선점을 다음 계획에 반영</button></p></div>)}</section>}
 </>}
 </main>
 {edit&&<dialog open aria-label="기록 작성"><form onSubmit={submit}><h2>{({plans:'계획',tasks:'할 일',reviews:'회고',logs:'실행 기록'})[edit.kind]} {edit.old?'수정':'등록'}</h2>
 {edit.kind==='reviews'&&edit.old&&plans.some(p=>p.review===edit.old?.id)&&
   <p>연결된 계획은 저장 후 회고 노트에서 따로 갱신할 수 있습니다.</p>}
 {edit.task&&<p>{edit.task.title}</p>}{edit.source&&<p>반영할 개선점 · {edit.source.improve}</p>}
 {forms[edit.kind].map(key=><label key={key}>{fields[key]}<input name={key} required={key!=='reason'} maxLength={500} type={['start','end','due'].includes(key)?'date':['from','to'].includes(key)?'datetime-local':key==='minutes'?'number':'text'} min={key==='minutes'?1:undefined} defaultValue={edit.old?.[key]??''}/></label>)}
 {['plans','tasks'].includes(edit.kind)&&<label>우선순위<select name="priority" defaultValue={edit.old?.priority??'보통'}>{priority.map(p=><option key={p}>{p}</option>)}</select></label>}
 {error&&<p role="alert">{error}</p>}
 <div className="tools"><button type="button" disabled={busy} onClick={()=>{setError('');open(null)}}>취소</button><button className="primary" disabled={busy}>{busy?'저장 중…':'저장'}</button></div></form></dialog>}
 </>
}
createRoot(document.getElementById('root')!).render(<Gate><App/></Gate>)
