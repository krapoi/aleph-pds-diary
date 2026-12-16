import React,{useEffect,useState} from 'react'
import {onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,updatePassword,deleteUser,EmailAuthProvider,reauthenticateWithCredential,type User} from 'firebase/auth'
import {doc,setDoc,serverTimestamp} from 'firebase/firestore'
import {auth,home,revoke,erase,type Row} from './store'
import {kst} from './stats.mjs'

auth.languageCode='ko'
export function Gate({children}:{children:React.ReactNode}){
 const [user,set]=useState<User|null|undefined>()
 const [join,toggle]=useState(false),[busy,lock]=useState(false),[msg,say]=useState('')
 useEffect(()=>onAuthStateChanged(auth,u=>{set(u);say('');toggle(false)}),[])
 useEffect(()=>{
  if(!user)return
  let timer:number
  let live=true
  user.getIdTokenResult().then(r=>{if(live)timer=window.setTimeout(()=>auth.signOut(),Math.max(0,Date.parse(r.authTime)+86400000-Date.now()))})
  return ()=>{live=false;clearTimeout(timer)}
 },[user])
 if(user===undefined)return <main className="wrap">로그인 확인 중…</main>
 if(user)return <React.Fragment key={user.uid}>{children}</React.Fragment>
 return <main className="entry"><form onSubmit={async e=>{
  e.preventDefault()
  const fd=new FormData(e.currentTarget)
  lock(true);say('')
  try{
   const login=join?createUserWithEmailAndPassword:signInWithEmailAndPassword
   const {user}=await login(auth,String(fd.get('email')).trim(),String(fd.get('password')))
   if(join)await sendEmailVerification(user).catch(()=>alert('인증 메일을 보내지 못했습니다. 내 계정에서 다시 시도하세요.'))
  }catch{say(join?'가입할 수 없습니다. 이메일과 비밀번호를 확인해 주세요.':'이메일 또는 비밀번호를 확인해 주세요.')}
  finally{lock(false)}
 }}>
 <b>하루결　 /　 PLAN · DO · SEE</b>
 <h1>{join?'회원가입':'로그인'}</h1>
 <p>{join?'가입하면 인증 메일을 보내 드립니다.':'나만의 계획과 실행, 회고를 이어가세요.'}</p>
 <label>이메일<input type="email" required name="email" autoComplete="username"/></label>
 <label>비밀번호{join?' · 8자 이상':''}<input type="password" required minLength={join?8:1} name="password" autoComplete={join?'new-password':'current-password'}/></label>
 {msg&&<p role="alert">{msg}</p>}
 <button disabled={busy} className="primary">{join?'가입하기':'로그인'}</button>
 <button disabled={busy} type="button" onClick={()=>{toggle(!join);say('')}}>{join?'로그인으로 돌아가기':'회원가입'}</button>
 </form></main>
}
export function Account(){
 const u=auth.currentUser!
 const [busy,lock]=useState(false),[msg,say]=useState('')
 async function run(fn:()=>Promise<any>){
  lock(true);say('')
  try{await fn()}catch{say('처리하지 못했습니다. 비밀번호와 연결 상태를 확인하고 다시 시도하세요.')}finally{lock(false)}
 }
 return <section className="account"><div className="line"><b>{u.email}</b><button disabled={busy} onClick={()=>run(async()=>{await revoke();await auth.signOut()})}>모든 기기 로그아웃</button></div>
 {!u.emailVerified&&<aside>메일의 인증 링크를 연 뒤 인증 상태를 확인하세요. 기존 기록 이관에는 인증이 필요합니다.
 <button disabled={busy} onClick={()=>run(async()=>{await u.reload();await u.getIdToken(true);location.reload()})}>인증 확인</button>
 <button disabled={busy} onClick={()=>run(async()=>{await sendEmailVerification(u);say('메일을 보냈습니다.')})}>메일 재전송</button></aside>}
 <details><summary>내 계정 · {u.emailVerified?'이메일 인증 완료':'인증 대기'}</summary>
 <p>로그인 유지 시간은 최대 24시간입니다. 탈퇴하면 이 계정의 다이어리와 관찰 기록을 모두 삭제합니다. 먼저 전체 내보내기로 보관하세요.</p>
 <form onSubmit={e=>{
  e.preventDefault()
  const form=e.currentTarget,fd=new FormData(form)
  const remove=(e.nativeEvent as SubmitEvent).submitter?.id==='remove'
  const next=String(fd.get('next'))
  if(remove&&!confirm('저장한 모든 기록과 계정을 영구 삭제하시겠습니까?'))return
  if(!remove&&next.length<8)return say('새 비밀번호를 8자 이상 입력하세요.')
  form.reset()
  run(async()=>{
   await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email!,String(fd.get('current'))))
   if(remove){await erase();await revoke();await deleteUser(u)}
   else{await updatePassword(u,next);await revoke();await auth.signOut()}
  })
 }}>
 <label>현재 비밀번호<input type="password" name="current" required autoComplete="current-password"/></label>
 <label>새 비밀번호 · 변경 시에만 입력<input type="password" name="next" autoComplete="new-password"/></label>
 <button disabled={busy}>비밀번호 변경 후 로그아웃</button><button disabled={busy} id="remove">계정 삭제</button></form></details>
 {msg&&<p role="alert">{msg}</p>}</section>
}
export function Study({rows}:{rows:Row[]}){
 const setup=rows.find(r=>r.id==='setup'),change=rows.find(r=>r.id==='change')
 const days=rows.filter(r=>/^d[1-5]$/.test(r.id)).sort((a,b)=>a.id.localeCompare(b.id))
 const n=days.length,changing=n===2&&!change
 const [busy,lock]=useState(false),[msg,say]=useState('')
 const date=(r:Row)=>kst(r.at.toDate())
 const total=(list:Row[])=>list.reduce((s,r)=>s+r.minutes,0)
 function result(title:string,list:Row[]){
  return list.length>0&&<p>{title} · 합계 {total(list)}분 / 평균 {(total(list)/list.length).toFixed(1)}분</p>
 }
 return <section><details open={!!setup}><summary>5일 관찰　{n} / 5일</summary>
 <h2>첫 작업을 미리 정하면 하루 작곡 시간이 늘어날까?</h2>
 <p>서울 기준 하루 실제 작곡 시간(분) · 준비 시간 제외, 겹친 시간은 한 번만 계산합니다. 자정에 나누고 분 단위 정수로 입력하세요. 쉬었다면 0분, 결측은 제외합니다. 주 시작은 월요일이며 평균은 소수 첫째 자리까지 반올림합니다.</p>
 <p>1~2일차 · 첫 작업을 미리 정하지 않고 작곡</p>
 {change&&<p>3~5일차 · 시작 전 첫 작업 한 줄 적기<br/>{date(change)} 변경 · {change.reason} (1·2일차 기준)</p>}
 {days.map((r,i)=><p key={r.id}>{i+1}일차　{date(r)} KST　<b>{r.minutes}분</b>　{r.note}</p>)}
 {result('변경 전',days.slice(0,2))}{result('변경 후',days.slice(2))}{result('전체',days)}
 {n<5&&<form key={n+String(changing)+String(!!setup)} onSubmit={async e=>{
  e.preventDefault()
  const fd=new FormData(e.currentTarget)
  const id=!setup?'setup':changing?'change':'d'+(n+1)
  const data=!setup?{metric:'하루 실제 작곡 시간',unit:'분',rule:'첫 작업 사전 지정 없음'}:changing?{reason:String(fd.get('note')),refs:['d1','d2'],rule:'첫 작업 한 줄 적기'}:{minutes:Number(fd.get('minutes')),note:String(fd.get('note'))}
  lock(true);say('')
  try{await setDoc(doc(home(),'study',id),{...data,at:serverTimestamp()})}
  catch{say('저장할 수 없습니다. 오늘 기록과 변경 순서를 확인하세요.')}finally{lock(false)}
 }}>
 {!setup?<p>앱과 별도로 과제 플랫폼에도 ‘5일 관찰 시작’을 남겨 주세요.</p>:changing?<label>1·2일차를 근거로 첫 작업을 한 줄로 정하려는 이유<input name="note" required pattern=".*\S.*" maxLength={300}/></label>:<>
 <label>오늘 작곡 시간(분)<input required type="number" min="0" max="1440" name="minutes"/></label>
 <label>{n>=2?'시작 전 정한 첫 작업':'오늘의 기록'}<input name="note" required maxLength={300}/></label></>}
 <button className="primary" disabled={busy}>{!setup?'5일 관찰 시작':changing?'계획 규칙 1회 변경':(n+1)+'일차 확정'}</button>
 </form>}{msg&&<p role="alert">{msg}</p>}</details></section>
}
