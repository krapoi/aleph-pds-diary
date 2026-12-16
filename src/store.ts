import {initializeApp} from 'firebase/app'
import {getDocFromServer, getFirestore, collection, doc, onSnapshot, runTransaction} from 'firebase/firestore'
import {getAuth,browserSessionPersistence,initializeAuth} from 'firebase/auth'
import {serverTimestamp,setDoc,getDocsFromServer,writeBatch} from 'firebase/firestore'
const config=await fetch('/__/firebase/init.json').then(r=>r.json())
const app=initializeApp(config)
export const auth=initializeAuth(app,{persistence:browserSessionPersistence})
export const db=getFirestore(app)
export const home=()=>doc(db,'users',auth.currentUser!.uid)
export const revoke=()=>setDoc(doc(db,'revoked',auth.currentUser!.uid),{at:serverTimestamp()})
export async function erase(){
 for(const name of names){
  const rows=await getDocsFromServer(collection(home(),name))
  for(let i=0;i<rows.size;i+=400){
   const batch=writeBatch(db)
   rows.docs.slice(i,i+400).forEach(d=>batch.delete(d.ref))
   await batch.commit()
  }
 }
}
const names = ['plans','revisions','tasks','logs','completions','reviews','study'] as const
export type Kind = typeof names[number]
export type Row = {id:string, [key:string]:any}
export type Data = Record<Kind,Row[]>
export const empty:Data={plans:[],revisions:[],tasks:[],logs:[],completions:[],reviews:[],study:[]}
export function listen(update:(data:Data)=>void,fail:(e:any)=>void){
  const loaded = new Set<string>()
  const data={...empty}
  const cancels = names.map(name=>onSnapshot(collection(home(),name),{includeMetadataChanges:true},snap=>{
    if(snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
    data[name]=snap.docs.map(d=>({...d.data(),id:d.id}))
    loaded.add(name)
    if(loaded.size===names.length) update({...data})
  },fail))
  return ()=>cancels.forEach(cancel=>cancel())
}
export async function save(kind:Kind, values:Record<string,any>, old?:Row){
  const ref=old?doc(home(),kind,old.id):doc(collection(home(),kind))
  const now = new Date().toISOString()
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data()
    if(current?.version!==old?.version) throw Error('다른 변경이 있습니다. 다시 열어 주세요.')
    const version=(current?.version??0)+1
    const next={...current,...values,version,updated:now}
    tx.set(ref,next)
    if(kind==='plans') tx.set(doc(home(),'revisions',ref.id+'_'+version),{...next,plan:ref.id})
  })
  return ref.id
}
export async function complete(task:Row){
  const ref=doc(home(),'tasks',task.id)
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data()
    if(!current || current.deleted || current.version!==task.version) return
    const done=!task.done
    const updated=new Date().toISOString()
    tx.update(ref,{done,updated,version:task.version+1})
    tx.set(doc(home(),'completions',task.id),{task:task.id,done,updated})
  }).catch(async error=>{
    const stored=(await getDocFromServer(ref)).data()
    if(stored?.version!==task.version+1 || stored.done!==!task.done) throw error
  })
}
