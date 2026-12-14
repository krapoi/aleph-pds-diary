import {initializeApp} from 'firebase/app'
import {getDocFromServer, getFirestore, collection, doc, onSnapshot, runTransaction} from 'firebase/firestore'
const app = initializeApp({projectId:'aleph-pds-diary',appId:'1:484998643339:web:6dfe2b6c07ac176747de8e'})
const db = getFirestore(app)
const names = ['plans','revisions','tasks','logs','completions','reviews'] as const
export type Kind = typeof names[number]
export type Row = {id:string, [key:string]:any}
export type Data = Record<Kind,Row[]>
export const empty:Data={plans:[],revisions:[],tasks:[],logs:[],completions:[],reviews:[]}
export function listen(update:(data:Data)=>void,fail:()=>void){
  const loaded = new Set<string>()
  const data={...empty}
  const cancels = names.map(name=>onSnapshot(collection(db,name),{includeMetadataChanges:true},snap=>{
    if(snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
    data[name]=snap.docs.map(d=>({...d.data(),id:d.id}))
    loaded.add(name)
    if(loaded.size===names.length) update({...data})
  },fail))
  return ()=>cancels.forEach(cancel=>cancel())
}
export async function save(kind:Kind, values:Record<string,any>, old?:Row){
  const ref=old?doc(db,kind,old.id):doc(collection(db,kind))
  const now = new Date().toISOString()
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data()
    if(current?.version!==old?.version) throw Error('다른 변경이 있습니다. 다시 열어 주세요.')
    const version=(current?.version??0)+1
    const next={...current,...values,version,updated:now}
    tx.set(ref,next)
    if(kind==='plans') tx.set(doc(db,'revisions',ref.id+'_'+version),{...next,plan:ref.id})
  })
  return ref.id
}
export async function complete(task:Row){
  const ref=doc(db,'tasks',task.id)
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data()
    if(!current || current.deleted || current.version!==task.version) return
    const done=!task.done
    const updated=new Date().toISOString()
    tx.update(ref,{done,updated,version:task.version+1})
    tx.set(doc(db,'completions',task.id),{task:task.id,done,updated})
  }).catch(async error=>{
    const stored=(await getDocFromServer(ref)).data()
    if(stored?.version!==task.version+1 || stored.done!==!task.done) throw error
  })
}
